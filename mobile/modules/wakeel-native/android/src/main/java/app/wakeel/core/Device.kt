package app.wakeel.core

import android.app.ActivityManager
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.AudioAttributes
import android.media.ExifInterface
import android.media.MediaPlayer
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.StatFs
import android.os.SystemClock
import android.provider.CalendarContract
import android.provider.CalendarContract.Calendars
import android.provider.CalendarContract.Events
import android.provider.CalendarContract.Instances
import android.speech.tts.TextToSpeech
import androidx.core.content.FileProvider
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory

/** Connections that stay open: encrypted ones for mail, whose certificate must belong to the host, and ones to the person's other device on the same Wi-Fi, which the engine seals itself. */
object Wires {
  private val all = ConcurrentHashMap<Int, Socket>(); private val next = AtomicInteger(); private val doors = ConcurrentHashMap<Int, ServerSocket>()
  private fun keep(s: Socket) = next.incrementAndGet().also { all[it] = s }
  fun open(host: String, port: Int): Int {
    val plain = Socket()
    try {
      plain.connect(InetSocketAddress(host, port), 20_000); plain.soTimeout = 30_000
      val t = (SSLSocketFactory.getDefault() as SSLSocketFactory).createSocket(plain, host, port, true) as SSLSocket
      t.sslParameters = t.sslParameters.apply { endpointIdentificationAlgorithm = "HTTPS" }
      t.startHandshake()
      return keep(t)
    } catch (e: IOException) { plain.close(); throw e }
  }
  private fun get(id: Int) = all[id] ?: throw IOException("closed")
  fun write(id: Int, b: ByteArray) = get(id).outputStream.run { write(b); flush() }
  fun read(id: Int): ByteArray { val buf = ByteArray(65536); val n = get(id).inputStream.read(buf); return if (n < 0) ByteArray(0) else buf.copyOf(n) }
  fun close(id: Int) { all.remove(id)?.close() }
  private fun near(a: InetAddress) = a is Inet4Address && (a.isSiteLocalAddress || a.isLinkLocalAddress || a.isLoopbackAddress)
  fun addresses(): List<String> = try { NetworkInterface.getNetworkInterfaces().toList().filter { it.isUp && !it.isLoopback }.flatMap { it.inetAddresses.toList() }.filter { near(it) }.mapNotNull { it.hostAddress } } catch (e: IOException) { emptyList() }
  fun reach(host: String, port: Int, timeout: Int): Int {
    require(Regex("""\d{1,3}(\.\d{1,3}){3}""").matches(host)) // an address, so no name is ever looked up
    val a = InetAddress.getByName(host); require(near(a))
    val s = Socket()
    try { s.connect(InetSocketAddress(a, port), timeout); s.soTimeout = 60_000; return keep(s) } catch (e: IOException) { s.close(); throw e }
  }
  fun listen(port: Int): Int { val d = ServerSocket(); try { d.reuseAddress = true; d.bind(InetSocketAddress(port), 8) } catch (e: IOException) { d.close(); throw e }; return next.incrementAndGet().also { doors[it] = d } }
  /** Waits for the next caller. Callers from outside the local network are dropped unanswered. */
  fun accept(id: Int): Int { val d = doors[id] ?: throw IOException("closed"); while (true) { val s = d.accept(); if (near(s.inetAddress)) { s.soTimeout = 60_000; return keep(s) }; s.close() } }
  fun shut(id: Int) { doors.remove(id)?.close() }
}

/** The phone's calendar. Accounts signed in to Google keep it in step with Google Calendar. */
object Cal {
  fun ready(c: Context) = listOf(android.Manifest.permission.READ_CALENDAR, android.Manifest.permission.WRITE_CALENDAR).all { c.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }
  fun read(c: Context, from: Long, to: Long): List<Map<String, Any>> {
    val uri = Instances.CONTENT_URI.buildUpon().also { ContentUris.appendId(it, from); ContentUris.appendId(it, to) }.build(); val out = ArrayList<Map<String, Any>>()
    c.contentResolver.query(uri, arrayOf(Instances.TITLE, Instances.BEGIN, Instances.END, Instances.ALL_DAY, Instances.EVENT_LOCATION), "${Instances.VISIBLE} = 1", null, "${Instances.BEGIN} ASC")?.use { q ->
      while (q.moveToNext() && out.size < 500) {
        val day = q.getInt(3) == 1; val shift = if (day) TimeZone.getDefault().getOffset(q.getLong(1)) else 0 // whole days are kept in UTC
        out.add(mapOf("title" to (q.getString(0) ?: ""), "at" to (q.getLong(1) - shift).toDouble(), "end" to (q.getLong(2) - shift).toDouble(), "allDay" to day, "place" to (q.getString(4) ?: "")))
      }
    }
    return out
  }
  fun add(c: Context, title: String, note: String, at: Long, end: Long) {
    val id = c.contentResolver.query(Calendars.CONTENT_URI, arrayOf(Calendars._ID), "${Calendars.CALENDAR_ACCESS_LEVEL} >= ${Calendars.CAL_ACCESS_CONTRIBUTOR} AND ${Calendars.SYNC_EVENTS} = 1", null, "${Calendars.ACCOUNT_TYPE} = 'com.google' DESC, ${Calendars.IS_PRIMARY} DESC")
      ?.use { if (it.moveToFirst()) it.getLong(0) else null } ?: throw ControlError("ERR_CALENDAR", "مفيش تقويم على الموبايل، سجّل حساب جوجل الأول")
    c.contentResolver.insert(Events.CONTENT_URI, ContentValues().apply { put(Events.CALENDAR_ID, id); put(Events.TITLE, title); put(Events.DESCRIPTION, note); put(Events.DTSTART, at); put(Events.DTEND, end); put(Events.EVENT_TIMEZONE, TimeZone.getDefault().id) })
      ?: throw ControlError("ERR_CALENDAR", "التقويم رفض الإضافة")
  }
}

object Health {
  private fun gb(n: Long) = String.format(Locale.US, "%.1f GB", n / 1e9)
  fun text(c: Context): String {
    val b = c.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)); val m = ActivityManager.MemoryInfo().also { c.getSystemService(ActivityManager::class.java).getMemoryInfo(it) }
    val d = StatFs(Environment.getDataDirectory().path); val n = c.getSystemService(ConnectivityManager::class.java).run { getNetworkCapabilities(activeNetwork) }
    val state = when (b?.getIntExtra(BatteryManager.EXTRA_HEALTH, 0)) { BatteryManager.BATTERY_HEALTH_GOOD -> "سليمة"; BatteryManager.BATTERY_HEALTH_OVERHEAT -> "سخنة جداً"; BatteryManager.BATTERY_HEALTH_DEAD -> "تالفة"; else -> "غير معروفة" }
    return listOf("الجهاز: ${Build.MANUFACTURER} ${Build.MODEL}، أندرويد ${Build.VERSION.RELEASE}",
      "البطارية: ${b?.getIntExtra(BatteryManager.EXTRA_LEVEL, 0)}%${if ((b?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0) " وبتشحن" else ""}، حالتها $state، حرارتها ${(b?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0) / 10}°",
      "الرام: فاضي ${gb(m.availMem)} من ${gb(m.totalMem)}${if (m.lowMemory) " (الذاكرة قليلة)" else ""}", "التخزين: فاضي ${gb(d.availableBytes)} من ${gb(d.totalBytes)}",
      "الاتصال: ${if (n == null) "مفيش" else if (n.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) "واي فاي" else if (n.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) "بيانات الموبايل" else "شبكة أخرى"}",
      "شغال من ${SystemClock.elapsedRealtime() / 3_600_000} ساعة").joinToString("\n")
  }
}

object Voice {
  private var tts: TextToSpeech? = null
  private var player: MediaPlayer? = null
  /** Each line in its own language, so a language lesson sounds right in both. False when no voice is installed for any of it. */
  private fun say(t: TextToSpeech, text: String, other: String): Boolean {
    t.stop(); var said = false
    text.lines().filter { it.isNotBlank() }.forEachIndexed { n, line ->
      if (t.setLanguage(if (Regex("[\\u0600-\\u06FF]").containsMatchIn(line)) (if (t.isLanguageAvailable(Locale("ar", "EG")) >= TextToSpeech.LANG_COUNTRY_AVAILABLE) Locale("ar", "EG") else Locale("ar")) else Locale.forLanguageTag(other)) >= TextToSpeech.LANG_AVAILABLE) {
        said = true; line.chunked(minOf(TextToSpeech.getMaxSpeechInputLength() - 1, 3000)).forEachIndexed { i, s -> t.speak(s, TextToSpeech.QUEUE_ADD, null, "w$n-$i") }
      }
    }
    return said
  }
  fun speaking() = tts?.isSpeaking == true || player != null
  /** Plays a finished recording. The file is erased as soon as it is open. */
  fun play(c: Context, sound: ByteArray): Boolean {
    stop(); val f = File.createTempFile("say", ".wav", c.cacheDir)
    return try {
      f.writeBytes(sound)
      player = MediaPlayer().apply {
        setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
        f.inputStream().use { setDataSource(it.fd) }
        setOnCompletionListener { end(it) }; setOnErrorListener { p, _, _ -> end(p); true }; prepare(); start()
      }; true
    } catch (e: Exception) { player?.let { end(it) }; false } finally { f.delete() }
  }
  private fun end(p: MediaPlayer) { if (player === p) player = null; p.release() }
  fun speak(c: Context, text: String, other: String, done: (Boolean) -> Unit) {
    tts?.let { return done(say(it, text, other)) }
    var t: TextToSpeech? = null
    t = TextToSpeech(c.applicationContext) { s -> if (s == TextToSpeech.SUCCESS && t != null) { tts = t; done(say(t!!, text, other)) } else done(false) }
  }
  /** The same voice into a recording. Its own copy of the speech service, so talking and recording do not stop each other. */
  fun file(c: Context, text: String, man: Boolean): ByteArray? {
    val up = java.util.concurrent.CountDownLatch(1); var good = false
    val t = TextToSpeech(c.applicationContext) { good = it == TextToSpeech.SUCCESS; up.countDown() }
    val f = File.createTempFile("say", ".wav", c.cacheDir)
    try {
      if (!up.await(20, java.util.concurrent.TimeUnit.SECONDS) || !good) return null
      val egypt = Locale("ar", "EG"); val want = if (!Regex("[\\u0600-\\u06FF]").containsMatchIn(text)) Locale("en", "US") else if (t.isLanguageAvailable(egypt) >= TextToSpeech.LANG_COUNTRY_AVAILABLE) egypt else Locale("ar")
      if (t.setLanguage(want) < TextToSpeech.LANG_AVAILABLE) return null
      t.setPitch(if (man) 0.9f else 1.08f)
      val done = java.util.concurrent.CountDownLatch(1); var ok = false
      t.setOnUtteranceProgressListener(object : android.speech.tts.UtteranceProgressListener() {
        override fun onStart(id: String?) {}
        override fun onDone(id: String?) { ok = true; done.countDown() }
        @Deprecated("Deprecated in Java") override fun onError(id: String?) { done.countDown() }
        override fun onError(id: String?, code: Int) { done.countDown() }
      })
      if (t.synthesizeToFile(text.take(TextToSpeech.getMaxSpeechInputLength() - 1), android.os.Bundle(), f, "film") != TextToSpeech.SUCCESS) return null
      return if (done.await(120, java.util.concurrent.TimeUnit.SECONDS) && ok && f.length() > 100) f.readBytes() else null
    } finally { t.shutdown(); f.delete() }
  }
  fun stop() { tts?.stop(); player?.let { end(it) } }
}

/** Where the camera app leaves a photo for this app. It is erased as soon as it is read. */
class Shots : FileProvider()
object Photo {
  /** Small enough for a model, upright, and without the place and time a camera hides inside. */
  fun shrink(b: ByteArray): ByteArray {
    val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }; BitmapFactory.decodeByteArray(b, 0, b.size, o)
    if (o.outWidth <= 0) throw ControlError("ERR_PHOTO", "الملف ده مش صورة")
    val big = maxOf(o.outWidth, o.outHeight); val max = 1800
    val raw = BitmapFactory.decodeByteArray(b, 0, b.size, BitmapFactory.Options().apply { inSampleSize = generateSequence(1) { it * 2 }.first { big / (it * 2) < max } }) ?: throw ControlError("ERR_PHOTO", "الملف ده مش صورة")
    val turn = when (ExifInterface(ByteArrayInputStream(b)).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1)) { 3 -> 180f; 6 -> 90f; 8 -> 270f; else -> 0f }
    val s = minOf(1f, max / maxOf(raw.width, raw.height).toFloat())
    val out = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, Matrix().apply { postScale(s, s); postRotate(turn) }, true)
    return ByteArrayOutputStream().also { out.compress(Bitmap.CompressFormat.JPEG, 85, it) }.toByteArray()
  }
}
