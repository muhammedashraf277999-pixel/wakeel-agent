package app.wakeel.core

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.media.MediaMuxer
import android.net.Uri
import android.os.Build
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** What a model needs from a long video: its sound as it is, and frames with their times on one picture. Seconds of work and a few megabytes, whatever the size of the video. */
object Clip {
  private const val COLUMNS = 5
  private const val ROWS = 4
  private const val RATE = 16_000
  private const val MOST_SOUND = 60_000_000L

  fun light(c: Context, uri: Uri): Map<String, Any?> = mapOf("sound" to sound(c, uri), "sheet" to try { sheet(c, uri) } catch (e: Exception) { null })

  /** Up to a quarter of an hour the sound is copied as it is. A longer one is written again as speech needs it, about 15 MB for an hour. Null when there is no sound that can be read. */
  private fun sound(c: Context, uri: Uri): ByteArray? {
    val x = MediaExtractor(); val out = File.createTempFile("clip", ".m4a", c.cacheDir)
    try {
      x.setDataSource(c, uri, null)
      val track = (0 until x.trackCount).firstOrNull { x.getTrackFormat(it).getString(MediaFormat.KEY_MIME).orEmpty().startsWith("audio/") } ?: return null
      val format = x.getTrackFormat(track); val length = if (format.containsKey(MediaFormat.KEY_DURATION)) format.getLong(MediaFormat.KEY_DURATION) else Long.MAX_VALUE; x.selectTrack(track)
      val m = MediaMuxer(out.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
      try { if (format.getString(MediaFormat.KEY_MIME) == MediaFormat.MIMETYPE_AUDIO_AAC && length <= 900_000_000L) copy(x, format, m) else speech(x, format, m); m.stop() } finally { try { m.release() } catch (e: Exception) { } }
      if (out.length() > MOST_SOUND) throw ControlError("ERR_CLIP", "الفيديو أطول من اللي أقدر ألخصه مرة واحدة. قسمه نصين")
      return out.readBytes()
    } catch (e: ControlError) { throw e } catch (e: Exception) { return null } finally { x.release(); out.delete() }
  }

  private fun copy(x: MediaExtractor, format: MediaFormat, m: MediaMuxer) {
    val to = m.addTrack(format); m.start()
    val buf = ByteBuffer.allocate(maxOf(1 shl 18, if (format.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) format.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE) else 0)); val info = MediaCodec.BufferInfo()
    while (true) { val n = x.readSampleData(buf, 0); if (n < 0) break; info.set(0, n, x.sampleTime, MediaCodec.BUFFER_FLAG_KEY_FRAME); m.writeSampleData(to, buf, info); x.advance() }
  }

  /** One channel, 16 kHz, 32 kbit/s. Decoded as fast as the phone can, many times faster than playing it. */
  private fun speech(x: MediaExtractor, format: MediaFormat, m: MediaMuxer) {
    val dec = MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME)!!); val enc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)
    try {
      dec.configure(format, null, null, 0); dec.start()
      enc.configure(MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, RATE, 1).apply { setInteger(MediaFormat.KEY_BIT_RATE, 32_000); setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC); setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16_384) }, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE); enc.start()
      val info = MediaCodec.BufferInfo(); val got = MediaCodec.BufferInfo(); var to = -1; var written = 0L
      /** Takes what is ready from the encoder; after the end, all of it. */
      fun drain(end: Boolean) {
        var idle = 0
        while (true) {
          val i = enc.dequeueOutputBuffer(got, if (end) 10_000 else 0)
          if (i == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { to = m.addTrack(enc.outputFormat); m.start(); continue }
          if (i < 0) { if (!end || ++idle > 500) return; continue }
          if (got.size > 0 && got.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0) m.writeSampleData(to, enc.getOutputBuffer(i)!!, got)
          enc.releaseOutputBuffer(i, false); if (got.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return
        }
      }
      fun give(s: ShortArray, size: Int, end: Boolean) {
        var from = 0; var last = end // the end is said once, even with nothing left to give
        while (from < size || last) {
          val i = enc.dequeueInputBuffer(10_000); if (i < 0) { drain(false); continue }
          val b = enc.getInputBuffer(i)!!.apply { clear() }; val n = minOf(size - from, b.remaining() / 2); b.order(ByteOrder.nativeOrder()).asShortBuffer().put(s, from, n); from += n
          enc.queueInputBuffer(i, 0, n * 2, written * 1_000_000 / RATE, if (end && from == size) MediaCodec.BUFFER_FLAG_END_OF_STREAM else 0); written += n; if (from == size) last = false; drain(false)
        }
      }
      var rate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE); var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
      var raw = ShortArray(0); var small = ShortArray(0); var phase = 0; var sum = 0L; var count = 0; var last: Short = 0; var fed = false
      while (true) {
        if (!fed) { val i = dec.dequeueInputBuffer(5_000); if (i >= 0) { val n = x.readSampleData(dec.getInputBuffer(i)!!, 0); if (n < 0) { dec.queueInputBuffer(i, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM); fed = true } else { dec.queueInputBuffer(i, 0, n, x.sampleTime, 0); x.advance() } } }
        val o = dec.dequeueOutputBuffer(info, 5_000)
        if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { rate = dec.outputFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE); channels = dec.outputFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT) }
        if (o < 0) continue
        val s = dec.getOutputBuffer(o)!!.apply { position(info.offset); limit(info.offset + info.size) }.order(ByteOrder.nativeOrder()).asShortBuffer(); val n = s.remaining(); if (raw.size < n) raw = ShortArray(n); s.get(raw, 0, n); dec.releaseOutputBuffer(o, false)
        val room = (n / channels + 1) * (RATE / rate + 1) + 8; if (small.size < room) small = ShortArray(room); var k = 0; var f = 0
        while (f + channels <= n) {
          for (q in 0 until channels) sum += raw[f + q]; count += channels; f += channels; phase += RATE
          while (phase >= rate) { if (count > 0) { last = (sum / count).toInt().toShort(); sum = 0; count = 0 }; small[k++] = last; phase -= rate }
        }
        if (k > 0) give(small, k, false)
        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) break
      }
      give(small, 0, true); drain(true)
    } finally { dec.release(); enc.release() }
  }

  private fun sheet(c: Context, uri: Uri): ByteArray? {
    val r = MediaMetadataRetriever()
    try {
      r.setDataSource(c, uri)
      fun number(k: Int) = r.extractMetadata(k)?.toLongOrNull() ?: 0L
      val length = number(MediaMetadataRetriever.METADATA_KEY_DURATION); if (length <= 0) return null
      val turned = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION) % 180 != 0L
      val wide = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH); val high = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT); if (wide <= 0 || high <= 0) return null
      val ratio = if (turned) high.toFloat() / wide else wide.toFloat() / high
      val w = if (ratio >= 1) 400 else (400 * ratio).toInt().coerceAtLeast(80); val h = if (ratio >= 1) (400 / ratio).toInt().coerceAtLeast(80) else 400
      val all = Bitmap.createBitmap(w * COLUMNS, h * ROWS, Bitmap.Config.RGB_565); val on = Canvas(all); val ink = Paint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 26f; color = Color.WHITE }; val back = Paint().apply { color = Color.BLACK }
      for (i in 0 until COLUMNS * ROWS) {
        val at = length * (2 * i + 1) / (2 * COLUMNS * ROWS)
        val b = (if (Build.VERSION.SDK_INT >= 27) r.getScaledFrameAtTime(at * 1000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 400, 400) else r.getFrameAtTime(at * 1000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)) ?: continue
        val x = i % COLUMNS * w; val y = i / COLUMNS * h; on.drawBitmap(b, null, Rect(x, y, x + w, y + h), null); b.recycle()
        val said = "%d:%02d".format(java.util.Locale.US, at / 60_000, at / 1000 % 60); on.drawRect(x.toFloat(), y.toFloat(), x + ink.measureText(said) + 12, y + 34f, back); on.drawText(said, x + 6f, y + 27f, ink)
      }
      return ByteArrayOutputStream().also { all.compress(Bitmap.CompressFormat.JPEG, 80, it); all.recycle() }.toByteArray()
    } finally { r.release() }
  }
}
