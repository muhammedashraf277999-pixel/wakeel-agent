package app.wakeel.core

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.pdf.PdfDocument
import android.os.Handler
import android.os.Looper
import android.print.RealText
import android.util.Log
import android.view.View
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONArray
import org.json.JSONTokener
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/** A hidden page with no network and no files. It runs code the agent wrote, and prints PDF pages. */
object Page {
  private val main = Handler(Looper.getMainLooper())
  private fun <T> ui(seconds: Long = 20, fn: ((Result<T>) -> Unit) -> Unit): T {
    val done = CountDownLatch(1); val out = AtomicReference<Result<T>>()
    main.post { try { fn { if (out.compareAndSet(null, it)) done.countDown() } } catch (e: Throwable) { if (out.compareAndSet(null, Result.failure(e))) done.countDown() } }
    if (!done.await(seconds, TimeUnit.SECONDS)) throw ControlError("ERR_PAGE", "أخد وقت طويل")
    return out.get().getOrThrow()
  }
  @SuppressLint("SetJavaScriptEnabled")
  private fun <T> page(c: Context, html: String, width: Int, use: (WebView, () -> Unit) -> T): T {
    var gone = false
    val w = ui<WebView> { ok ->
      WebView.enableSlowWholeDocumentDraw()
      WebView(c.applicationContext).apply {
        settings.apply { javaScriptEnabled = true; blockNetworkLoads = true; allowFileAccess = false; allowContentAccess = false; useWideViewPort = false; textZoom = 100 }
        setLayerType(View.LAYER_TYPE_SOFTWARE, null)
        webViewClient = object : WebViewClient() {
          override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest) = true
          override fun onPageFinished(v: WebView, url: String) { ok(Result.success(v)) }
          override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean { gone = true; ok(Result.failure(ControlError("ERR_PAGE", "استهلك ذاكرة كبيرة واتوقف"))); return true }
        }
        if (width > 0) { measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(100, View.MeasureSpec.EXACTLY)); layout(0, 0, width, 100) }
        loadDataWithBaseURL("https://page.invalid/", html, "text/html", "utf-8", null)
      }
    }
    try { return use(w) { if (gone) throw ControlError("ERR_PAGE", "استهلك ذاكرة كبيرة واتوقف") } } finally { main.post { w.destroy() } }
  }
  private fun eval(w: WebView, js: String): Any? = ui<Any?> { ok -> w.evaluateJavascript(js) { ok(Result.success(JSONTokener(it ?: "null").nextValue())) } }

  fun run(c: Context, html: String, script: String, seconds: Int = 12): String = page(c, html, 0) { w, alive ->
    eval(w, "window.__r=null;(async()=>($script))().then(r=>{window.__r=String(r)},e=>{window.__r='error: '+e});0")
    val end = System.nanoTime() + seconds.coerceIn(1, 1800) * 1_000_000_000L
    var out: String? = null
    while (out == null) {
      if (System.nanoTime() > end) throw ControlError("ERR_PAGE", "أخد وقت طويل")
      Thread.sleep(80); alive(); out = eval(w, "window.__r") as? String
    }
    out
  }

  // Where each printed page starts and ends, moved up so no line of text or table row is cut in two.
  private const val BREAKS = """(h=>{const r=[],w=document.createTreeWalker(document.body,4),g=document.createRange();while(w.nextNode()){g.selectNodeContents(w.currentNode);for(const b of g.getClientRects())r.push([b.top,b.bottom])}
for(const t of document.querySelectorAll('tr,h1,h2,h3,img,blockquote')){const b=t.getBoundingClientRect();r.push([b.top,b.bottom+(t.tagName==='TR'?0:40)])}const all=document.documentElement.scrollHeight,o=[0];
while(o[o.length-1]+h<all&&o.length<500){const a=o[o.length-1];let e=a+h;for(let i=0;i<60;i++){const c=r.filter(b=>b[0]<e-.5&&b[1]>e+.5&&b[1]-b[0]<h&&b[0]>a+1);if(!c.length)break;e=Math.min(...c.map(b=>b[0]))}o.push(e)}o.push(all);return o})"""
  private const val W = 595; private const val H = 842; private const val MARGIN = 45 // A4 in points

  /** Words that can be searched and copied. A phone that cannot print this way gets a picture of each page. */
  fun pdf(c: Context, html: String): ByteArray = try { printed(c, html) } catch (e: Throwable) { Log.w("wakeel", "print: ${e.javaClass.simpleName}"); drawn(c, html) }

  private fun printed(c: Context, html: String): ByteArray = page(c, html, 700) { w, alive ->
    Thread.sleep(150); alive()
    val f = File.createTempFile("print", ".pdf", c.cacheDir)
    try {
      ui<Unit>(60) { ok -> RealText.print(w.createPrintDocumentAdapter("page"), f) { ok(if (it == null) Result.success(Unit) else Result.failure(it)) } }
      f.readBytes().also { if (it.size < 100 || String(it, 0, 5, Charsets.US_ASCII) != "%PDF-") throw IllegalStateException() }
    } finally { f.delete() }
  }

  private fun drawn(c: Context, html: String): ByteArray {
    val density = c.resources.displayMetrics.density; val width = 700
    return page(c, html, (width * density).toInt()) { w, alive ->
      val scale = (W - 2 * MARGIN) / width.toFloat(); val tall = (H - 2 * MARGIN) / scale
      Thread.sleep(150)
      val cuts = eval(w, "$BREAKS($tall)") as JSONArray
      val at = (0 until cuts.length()).map { cuts.getDouble(it).toFloat() }
      alive()
      ui<Unit> { ok ->
        val px = (width * density).toInt(); val full = (at.last() * density).toInt() + 1
        w.measure(View.MeasureSpec.makeMeasureSpec(px, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(full, View.MeasureSpec.EXACTLY)); w.layout(0, 0, px, full)
        w.postVisualStateCallback(1, object : WebView.VisualStateCallback() { override fun onComplete(id: Long) { ok(Result.success(Unit)) } })
      }
      Thread.sleep(150)
      ui<ByteArray>(60) { ok ->
        val doc = PdfDocument()
        try {
          for (i in 0 until at.size - 1) {
            val p = doc.startPage(PdfDocument.PageInfo.Builder(W, H, i + 1).create()); val s = scale / density
            p.canvas.translate(MARGIN.toFloat(), MARGIN.toFloat()); p.canvas.clipRect(0f, 0f, (W - 2 * MARGIN).toFloat(), (at[i + 1] - at[i]) * scale)
            p.canvas.scale(s, s); p.canvas.translate(0f, -at[i] * density); w.draw(p.canvas); doc.finishPage(p)
          }
          ok(Result.success(ByteArrayOutputStream().also { doc.writeTo(it) }.toByteArray()))
        } finally { doc.close() }
      }
    }
  }
}
