package app.wakeel.core

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import java.io.ByteArrayOutputStream

private const val MOST = 60_000_000

/** Reads what another app shared: text, or one file. Only real content links from other apps, never a path into this app's own storage. */
object Gift {
  /** The name people see. The link itself often ends in a number only, and the kind of a file is told by its name. */
  fun nameOf(c: Context, uri: Uri): String? {
    val name = c.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null } ?: return null
    val end = if ('.' in name) null else MimeTypeMap.getSingleton().getExtensionFromMimeType(c.contentResolver.getType(uri))
    return if (end == null) name else "$name.$end"
  }
  fun read(c: Context, i: Intent): Map<String, Any?> {
    @Suppress("DEPRECATION") val uri = i.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
    val out = mutableMapOf<String, Any?>("text" to listOfNotNull(i.getStringExtra(Intent.EXTRA_SUBJECT), i.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()).distinct().joinToString("\n").take(20_000), "name" to null, "mime" to null, "data" to null, "sheet" to null, "error" to null)
    if (uri == null) return out
    if (uri.scheme != ContentResolver.SCHEME_CONTENT || uri.authority.orEmpty().substringAfterLast('@').startsWith(c.packageName)) return out.apply { put("error", "refused") }
    val type = c.contentResolver.getType(uri) ?: i.type.orEmpty()
    try {
      val data = c.contentResolver.openInputStream(uri)?.use { s ->
        val all = ByteArrayOutputStream(); val buf = ByteArray(65536)
        while (true) { val n = s.read(buf); if (n < 0) break; all.write(buf, 0, n); if (all.size() > MOST) { out["error"] = "big"; return@use null } }
        all.toByteArray()
      }
      if (data != null) { out["name"] = nameOf(c, uri) ?: "shared"; out["mime"] = c.contentResolver.getType(uri) ?: i.type; out["data"] = data }
      if (data == null && out["error"] == "big" && type.startsWith("video/")) { val l = Clip.light(c, uri); val s = l["sound"]; if (s != null) { out["error"] = null; out["name"] = "${(nameOf(c, uri) ?: "video").substringBeforeLast('.').take(80)}.m4a"; out["mime"] = "audio/mp4"; out["data"] = s; out["sheet"] = l["sheet"] } }
    } catch (e: ControlError) { out["error"] = "big" } catch (e: Exception) { out["error"] = "read" }
    return out
  }
}
