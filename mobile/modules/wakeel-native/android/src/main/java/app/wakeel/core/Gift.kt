package app.wakeel.core

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

private const val MOST = 60_000_000

/** Reads what another app shared: text, or one file. Only real content links from other apps, never a path into this app's own storage. */
object Gift {
  /** The name people see. The link itself often ends in a number only, and the kind of a file is told by its name. */
  fun nameOf(c: Context, uri: Uri): String? {
    val name = c.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null } ?: return null
    val end = if ('.' in name) null else MimeTypeMap.getSingleton().getExtensionFromMimeType(c.contentResolver.getType(uri))
    return if (end == null) name else "$name.$end"
  }
  private const val SHUT = "الملف ده ما اتفتحش من مكانه. احفظه على الموبايل وجرب تاني، أو من التطبيق اللي هو فيه دوس مشاركة واختار وكيلي."
  /** What a picked file is. Some apps answer only a part of this, so nothing here may fail. */
  fun about(c: Context, uri: Uri): Map<String, Any?> {
    val name = try { nameOf(c, uri) } catch (e: Exception) { null }
    val size = try { c.contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { if (it.moveToFirst() && !it.isNull(0)) it.getLong(0) else null } } catch (e: Exception) { null }
    val mime = try { c.contentResolver.getType(uri) } catch (e: Exception) { null }
    return mapOf("uri" to uri.toString(), "name" to (name ?: uri.lastPathSegment?.substringAfterLast('/') ?: "file"), "size" to (size ?: 0L).toDouble(), "mime" to (mime ?: ""))
  }
  fun bytes(c: Context, uri: Uri, max: Long): ByteArray {
    val s = try { c.contentResolver.openInputStream(uri) } catch (e: Exception) { null } ?: throw Refused(SHUT)
    return s.use { val b = ByteArrayOutputStream(); val buf = ByteArray(65536)
      while (true) { val n = try { it.read(buf) } catch (e: java.io.IOException) { throw Refused(SHUT) }; if (n < 0) break; b.write(buf, 0, n); if (b.size() > max) throw Refused("الملف أكبر من ${max / 1_000_000} ميجا") }
      b.toByteArray() }
  }
  private val PICTURE = Regex("(?i).+\\.(jpe?g|png|webp)")
  private fun some(s: InputStream): ByteArray? { val b = ByteArrayOutputStream(); val buf = ByteArray(65536); while (true) { val n = s.read(buf); if (n < 0) return b.toByteArray(); b.write(buf, 0, n); if (b.size() > 20_000_000) return null } }
  /** A chat with its pictures, as WhatsApp hands it over: the words and the newest pictures in one light zip, films and recordings left out. */
  private fun pack(files: List<Pair<String, () -> ByteArray?>>, out: MutableMap<String, Any?>) {
    val all = ByteArrayOutputStream(); val zip = ZipOutputStream(all); val used = mutableSetOf<String>(); var chat: String? = null
    for ((name, open) in files.filter { it.first.endsWith(".txt", true) } + files.filter { PICTURE.matches(it.first) }.reversed().take(60)) {
      val words = name.endsWith(".txt", true)
      val body = try { open()?.let { if (words) it else Photo.shrink(it) } } catch (e: Exception) { null }
      if (body == null || name in used) continue
      if (all.size() + body.size / (if (words) 3 else 1) > 9_000_000) break
      used.add(name); zip.putNextEntry(ZipEntry(name)); zip.write(body); zip.closeEntry(); if (words && chat == null) chat = name.dropLast(4)
    }
    if (used.isEmpty()) { out["error"] = "read"; return }
    zip.close(); out["name"] = "${(chat ?: "photos").take(80)}.zip"; out["mime"] = "application/zip"; out["data"] = all.toByteArray()
  }
  private fun lighter(data: ByteArray, out: MutableMap<String, Any?>) {
    val files = mutableListOf<Pair<String, () -> ByteArray?>>(); var total = 0
    ZipInputStream(ByteArrayInputStream(data)).use { z -> while (total < 100_000_000) { val e = z.nextEntry ?: break; val name = e.name.substringAfterLast('/'); if (name.endsWith(".txt", true) || PICTURE.matches(name)) some(z)?.let { total += it.size; files.add(name to { it }) } } }
    pack(files, out)
  }
  fun read(c: Context, i: Intent): Map<String, Any?> {
    @Suppress("DEPRECATION") val list = if (i.action == Intent.ACTION_SEND_MULTIPLE) i.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM).orEmpty() else listOfNotNull(i.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))
    val uri = list.firstOrNull()
    val out = mutableMapOf<String, Any?>("text" to listOfNotNull(i.getStringExtra(Intent.EXTRA_SUBJECT), i.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()).distinct().joinToString("\n").take(20_000), "name" to null, "mime" to null, "data" to null, "sheet" to null, "error" to null)
    if (uri == null) return out
    if (list.any { it.scheme != ContentResolver.SCHEME_CONTENT || it.authority.orEmpty().substringAfterLast('@').startsWith(c.packageName) }) return out.apply { put("error", "refused") }
    if (list.size > 1) { pack(list.mapNotNull { u -> nameOf(c, u)?.let { it.replace(Regex("[/\\\\]"), "_") to { c.contentResolver.openInputStream(u)?.use(::some) } } }, out); return out }
    val type = c.contentResolver.getType(uri) ?: i.type.orEmpty()
    try {
      val data = c.contentResolver.openInputStream(uri)?.use { s ->
        val all = ByteArrayOutputStream(); val buf = ByteArray(65536)
        while (true) { val n = s.read(buf); if (n < 0) break; all.write(buf, 0, n); if (all.size() > MOST) { out["error"] = "big"; return@use null } }
        all.toByteArray()
      }
      if (data != null) { out["name"] = nameOf(c, uri) ?: "shared"; out["mime"] = c.contentResolver.getType(uri) ?: i.type; out["data"] = data }
      if (data != null && data.size > 9_000_000 && out["name"].toString().endsWith(".zip", true)) lighter(data, out)
      if (data == null && out["error"] == "big" && type.startsWith("video/")) { val l = Clip.light(c, uri); val s = l["sound"]; if (s != null) { out["error"] = null; out["name"] = "${(nameOf(c, uri) ?: "video").substringBeforeLast('.').take(80)}.m4a"; out["mime"] = "audio/mp4"; out["data"] = s; out["sheet"] = l["sheet"] } }
    } catch (e: ControlError) { out["error"] = "big" } catch (e: Exception) { out["error"] = "read" }
    return out
  }
}
