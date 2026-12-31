package app.wakeel.core

import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.net.Inet4Address
import java.net.InetAddress
import java.net.Proxy
import java.util.concurrent.TimeUnit

class Refused(message: String) : IOException(message)

object Net {
  private fun public4(b: ByteArray, o: Int = 0): Boolean {
    val x = b[o].toInt() and 255; val y = b[o + 1].toInt() and 255; val z = b[o + 2].toInt() and 255
    return !(x == 0 || x == 10 || x == 127 || x >= 224 || (x == 100 && y in 64..127) || (x == 169 && y == 254) || (x == 172 && y in 16..31) ||
      (x == 192 && y == 168) || (x == 192 && y == 0 && (z == 0 || z == 2)) || (x == 192 && y == 88 && z == 99) || (x == 198 && (y == 18 || y == 19)) || (x == 198 && y == 51 && z == 100) || (x == 203 && y == 0 && z == 113))
  }
  private val nat64 = byteArrayOf(0, 0x64, 0xff.toByte(), 0x9b.toByte(), 0, 0, 0, 0, 0, 0, 0, 0)
  fun isPublic(a: InetAddress): Boolean {
    val b = a.address
    if (a is Inet4Address) return public4(b)
    // IPv6-only mobile networks reach IPv4 sites through this prefix.
    if (b.copyOf(12).contentEquals(nat64)) return public4(b, 12)
    val first = ((b[0].toInt() and 255) shl 8) or (b[1].toInt() and 255); val second = ((b[2].toInt() and 255) shl 8) or (b[3].toInt() and 255)
    return first in 0x2000..0x3fff && first != 0x2002 && !(first == 0x2001 && (second < 0x200 || second == 0xdb8))
  }

  private val base = OkHttpClient.Builder().followRedirects(false).followSslRedirects(false).proxy(Proxy.NO_PROXY).connectTimeout(15, TimeUnit.SECONDS).readTimeout(0, TimeUnit.SECONDS).writeTimeout(60, TimeUnit.SECONDS)
  private val loop = base.build()
  // Checks the address the socket really reached, so a second DNS answer cannot swap it.
  private val open = base.addNetworkInterceptor { chain ->
    val to = chain.connection()?.route()?.socketAddress?.address
    if (to == null || !isPublic(to)) throw Refused("عنوان داخلي غير مسموح")
    chain.proceed(chain.request())
  }.build()

  private fun isLoop(u: HttpUrl) = u.scheme == "http" && (u.host == "127.0.0.1" || u.host == "localhost")

  fun fetch(url: String, method: String, headers: Map<String, String>, body: ByteArray?, timeout: Long, max: Int, loopback: Boolean, onLines: ((String) -> Unit)? = null): Map<String, Any?> {
    var u = url.toHttpUrlOrNull() ?: throw Refused("رابط غير صالح")
    var h = headers
    val end = System.nanoTime() + timeout * 1_000_000
    repeat(6) {
      val local = loopback && isLoop(u)
      if (!local && u.scheme != "https" || u.username.isNotEmpty() || u.password.isNotEmpty()) throw Refused("الرابط لازم يبدأ بـ https")
      val req = Request.Builder().url(u).method(method, if (method == "GET") null else (body ?: ByteArray(0)).toRequestBody(null))
      h.forEach { (k, v) -> req.header(k, v) }
      val call = (if (local) loop else open).newCall(req.build())
      call.timeout().timeout(maxOf(1L, end - System.nanoTime()), TimeUnit.NANOSECONDS)
      call.execute().use { r ->
        val next = if (method == "GET" && r.code in intArrayOf(301, 302, 303, 307, 308)) r.header("location")?.let { l -> u.resolve(l) } else null
        if (next == null) {
          val out = ByteArrayOutputStream(); val buf = ByteArray(16384); val stream = r.body!!.byteStream(); val line = ByteArrayOutputStream()
          while (true) {
            val n = stream.read(buf); if (n < 0) break
            out.write(buf, 0, n); if (out.size() > max) throw Refused("الرد أكبر من المسموح")
            if (onLines == null) continue
            // Whole lines only, so a letter is never cut in the middle.
            line.write(buf, 0, n)
            val last = (n - 1 downTo 0).firstOrNull { buf[it] == '\n'.code.toByte() } ?: continue
            val all = line.toByteArray(); val cut = all.size - (n - 1 - last)
            line.reset(); line.write(all, cut, all.size - cut); onLines(String(all, 0, cut, Charsets.UTF_8))
          }
          return mapOf("status" to r.code, "headers" to r.headers.names().associate { n -> n.lowercase() to r.headers.values(n).joinToString(", ") }, "body" to out.toByteArray())
        }
        val to = if (next.scheme == "http" && !local) next.newBuilder().scheme("https").port(if (next.port == 80) 443 else next.port).build() else next
        // Keys stay with the site they belong to.
        if (to.host != u.host || to.port != u.port || to.scheme != u.scheme) h = h.filterKeys { k -> k.lowercase() == "user-agent" || k.lowercase() == "range" }
        u = to
      }
    }
    throw Refused("تحويلات كثيرة")
  }
}
