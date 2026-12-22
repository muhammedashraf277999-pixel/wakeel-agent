package app.wakeel.core

import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Button

class ControlError(val code: String, message: String) : Exception(message)

/** Reads and presses inside the apps the person chose. The list lives in memory only: no signed-in person, no access. */
object Control {
  @Volatile var allowed: Set<String> = emptySet()
  @Volatile var service: ControlService? = null
  @Volatile private var stopped = false
  private class Item(val node: AccessibilityNodeInfo, val app: String, val label: String, val hint: String)
  private var items = listOf<Item>()

  // Never offered and never touched: this app (it could approve itself), system settings, installers and the store.
  private val never = setOf("com.android.settings", "com.android.systemui", "com.android.vending", "com.android.packageinstaller", "com.google.android.packageinstaller", "com.android.permissioncontroller", "com.google.android.permissioncontroller", "com.samsung.android.settings", "com.miui.securitycenter")
  private fun blocked(c: Context, app: String) = app == c.packageName || app in never

  fun installed(c: Context): List<Map<String, String>> = c.packageManager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
    .map { mapOf("id" to it.activityInfo.packageName, "name" to it.loadLabel(c.packageManager).toString()) }.distinctBy { it["id"] }.filter { !blocked(c, it["id"]!!) }.sortedBy { it["name"]!!.lowercase() }

  private fun ready(): ControlService {
    val s = service ?: throw ControlError("ERR_CONTROL", "إذن التحكم في التطبيقات مقفول. فعّله من الإعدادات في وكيلي.")
    if (stopped) throw ControlError("ERR_STOPPED", "المستخدم أوقف التحكم")
    if (s.getSystemService(KeyguardManager::class.java).isKeyguardLocked) throw ControlError("ERR_LOCKED", "الموبايل مقفول")
    return s
  }
  private fun root(s: ControlService, app: String? = null): AccessibilityNodeInfo {
    val r = s.rootInActiveWindow ?: throw ControlError("ERR_CONTROL", "الشاشة لسه بتفتح، جرّب تاني")
    val front = r.packageName?.toString() ?: ""
    if (front !in allowed || blocked(s, front) || (app != null && front != app)) throw ControlError("ERR_CONTROL", "التطبيق المفتوح دلوقتي مش من التطبيقات المسموحة لهذه المهمة")
    return r
  }

  fun open(app: String): String {
    stopped = false
    val s = ready()
    if (app !in allowed || blocked(s, app)) throw ControlError("ERR_CONTROL", "التطبيق ده مش في قائمة التطبيقات المسموحة")
    front(s, app)
    return screen(app)
  }
  private fun front(s: ControlService, app: String) {
    if (s.rootInActiveWindow?.packageName?.toString() == app) return
    s.startActivity((s.packageManager.getLaunchIntentForPackage(app) ?: throw ControlError("ERR_CONTROL", "التطبيق مش موجود")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    repeat(20) { Thread.sleep(400); if (s.rootInActiveWindow?.packageName?.toString() == app) { Thread.sleep(800); return } }
    throw ControlError("ERR_CONTROL", "التطبيق لم يفتح")
  }

  private fun words(n: AccessibilityNodeInfo) = listOfNotNull(n.text?.takeIf { !n.isPassword }, n.contentDescription).joinToString(" ").trim()
  private fun deep(n: AccessibilityNodeInfo, left: Int = 4): String {
    val own = words(n)
    if (own.isNotEmpty() || left == 0) return own
    return (0 until n.childCount).mapNotNull { n.getChild(it)?.let { c -> deep(c, left - 1).ifEmpty { null } } }.joinToString(" ")
  }
  private fun collect(n: AccessibilityNodeInfo, app: String, out: MutableList<Item>, seen: MutableSet<String>) {
    if (out.size >= 150) return
    if (n.isVisibleToUser) {
      val label = (if (n.isClickable || n.isEditable) deep(n) else words(n)).replace(Regex("\\s+"), " ").take(300)
      if (n.isClickable || n.isEditable || n.isScrollable || (label.isNotEmpty() && label !in seen)) { out.add(Item(n, app, label, n.viewIdResourceName?.substringAfter('/') ?: "")); seen.add(label) }
    }
    for (i in 0 until n.childCount) n.getChild(i)?.let { collect(it, app, out, seen) }
  }
  @Synchronized fun screen(app: String? = null): String {
    val s = ready(); val r = root(s, app); val out = mutableListOf<Item>()
    s.bar()
    collect(r, r.packageName.toString(), out, mutableSetOf())
    items = out
    return out.mapIndexed { i, x ->
      val kind = when { x.node.isPassword -> "password"; x.node.isEditable -> "field"; x.node.isClickable -> "button"; x.node.isScrollable -> "scroll"; else -> "text" }
      "[$i] $kind ${x.label}${if (x.label.isEmpty() && x.hint.isNotEmpty()) "(${x.hint})" else ""}${if (x.node.isChecked) " ✓" else ""}"
    }.joinToString("\n").take(8000)
  }
  /** What the numbered item really is, so the question to the person never relies on the model's words. */
  @Synchronized fun about(i: Int): Map<String, String> = items.getOrNull(i)?.let { mapOf("app" to it.app, "label" to it.label, "hint" to it.hint) } ?: throw ControlError("ERR_CONTROL", "الرقم ده مش على الشاشة")

  private fun find(s: ControlService, i: Int): AccessibilityNodeInfo {
    val want = items.getOrNull(i) ?: throw ControlError("ERR_CONTROL", "الرقم ده مش على الشاشة")
    if (want.app !in allowed) throw ControlError("ERR_CONTROL", "التطبيق ده مش في قائمة التطبيقات المسموحة")
    front(s, want.app) // the answer to a question may arrive after the person moved to another app
    val r = root(s, want.app)
    if (want.node.refresh() && want.node.isVisibleToUser) { val now = deep(want.node).replace(Regex("\\s+"), " ").take(300); if (now == want.label || want.node.isEditable) return want.node }
    val out = mutableListOf<Item>(); collect(r, want.app, out, mutableSetOf())
    return out.filter { it.label == want.label && it.hint == want.hint && it.node.isClickable == want.node.isClickable }.singleOrNull()?.node ?: throw ControlError("ERR_CONTROL", "الشاشة اتغيرت. اقرأها تاني.")
  }
  @Synchronized fun act(kind: String, i: Int, text: String): String {
    val s = ready()
    val app = if (kind == "back") root(s).packageName.toString() else items.getOrNull(i)?.app
    val ok = when (kind) {
      "tap" -> { var n: AccessibilityNodeInfo? = find(s, i); while (n != null && !n.isClickable) n = n.parent; n?.performAction(AccessibilityNodeInfo.ACTION_CLICK) ?: false }
      "type" -> { val n = find(s, i); if (n.isPassword) throw ControlError("ERR_CONTROL", "الكتابة في خانات كلمات المرور ممنوعة"); n.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text) }) }
      "down" -> find(s, i).performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)
      "up" -> find(s, i).performAction(AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD)
      "back" -> s.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
      else -> false
    }
    if (!ok) throw ControlError("ERR_CONTROL", "الحركة دي لم تنجح هنا")
    Thread.sleep(1500)
    return try { screen(app) } catch (e: ControlError) { if (e.code == "ERR_CONTROL") "تم. ${e.message}" else throw e }
  }
  fun stop() { stopped = true }
}

class ControlService : AccessibilityService() {
  private val main = Handler(Looper.getMainLooper())
  private var stop: Button? = null
  private val hide = Runnable { stop?.let { getSystemService(WindowManager::class.java).removeView(it) }; stop = null }
  override fun onServiceConnected() { Control.service = this }
  override fun onAccessibilityEvent(e: AccessibilityEvent) {}
  override fun onInterrupt() {}
  override fun onUnbind(i: Intent?): Boolean { Control.service = null; main.post(hide); return super.onUnbind(i) }
  /** A stop button stays above everything while the agent is using an app. */
  fun bar() = main.post {
    main.removeCallbacks(hide); main.postDelayed(hide, 45_000)
    if (stop == null) {
      val b = Button(this).apply { text = "وكيلي بيستخدم الموبايل · إيقاف"; setTextColor(Color.WHITE); setBackgroundColor(0xE60A3B2D.toInt()); isAllCaps = false; setPadding(40, 0, 40, 0); setOnClickListener { Control.stop(); main.post(hide) } }
      getSystemService(WindowManager::class.java).addView(b, WindowManager.LayoutParams(-2, -2, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT).apply { gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL; y = 90 })
      stop = b
    }
  }
}
