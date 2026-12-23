package app.wakeel.core

import android.annotation.SuppressLint
import android.app.Activity
import android.app.TimePickerDialog
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.MediaStore
import android.provider.Settings
import android.speech.RecognizerIntent
import android.text.format.DateFormat
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import androidx.core.content.FileProvider
import android.view.WindowManager
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.bouncycastle.crypto.generators.Argon2BytesGenerator
import org.bouncycastle.crypto.params.Argon2Parameters
import java.io.File
import java.io.IOException
import java.util.concurrent.Executors

private const val LISTEN = 7431
private const val SHOOT = 7432
private const val TAKEN = "wakeel_taken"

class WakeelModule : Module() {
  private val context: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  // Long waits must not hold up other calls, so every job gets its own thread.
  private val pool = Executors.newCachedThreadPool()
  private fun job(p: Promise, fn: () -> Any?) = pool.execute {
    try { p.resolve(fn()) } catch (e: ControlError) { p.reject(CodedException(e.code, e.message, null)) } catch (e: Refused) { p.reject(CodedException("ERR_REFUSED", e.message, null)) } catch (e: IOException) { p.reject(CodedException("ERR_NETWORK", "offline", null)) }
    catch (e: Throwable) { p.reject(CodedException("ERR_WAKEEL", e.javaClass.simpleName, null)) }
  }
  @Volatile private var gift: Intent? = null
  private var listening: Promise? = null
  private var shooting: Promise? = null
  private val shot get() = File(File(context.cacheDir, "shots").apply { mkdirs() }, "photo.jpg")
  private fun open(i: Intent) = try { context.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true } catch (e: RuntimeException) { false }

  @SuppressLint("BatteryLife")
  override fun definition() = ModuleDefinition {
    Name("WakeelNative")
    Events("said", "shared")
    // Something shared from another app. It waits here until the person is signed in and the screens ask for it.
    OnNewIntent { i -> if (i.action == Intent.ACTION_SEND) { gift = i; sendEvent("shared", mapOf()) } }
    AsyncFunction("takeShared") { promise: Promise -> job(promise) {
      val first = appContext.currentActivity?.intent?.takeIf { it.action == Intent.ACTION_SEND && it.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0 && !it.hasExtra(TAKEN) }
      val i = gift ?: first; gift = null; first?.putExtra(TAKEN, true)
      i?.let { Gift.read(context, it) }
    } }
    AsyncFunction("argon2") { password: String, salt: ByteArray, promise: Promise -> job(promise) {
      val out = ByteArray(32)
      Argon2BytesGenerator().apply { init(Argon2Parameters.Builder(Argon2Parameters.ARGON2_id).withVersion(Argon2Parameters.ARGON2_VERSION_13).withMemoryAsKB(65536).withIterations(3).withParallelism(1).withSalt(salt).build()) }
        .generateBytes(password.toByteArray(Charsets.UTF_8), out)
      out
    } }
    AsyncFunction("fetch") { url: String, method: String, headers: Map<String, String>, body: ByteArray?, timeout: Double, max: Int, loopback: Boolean, promise: Promise ->
      job(promise) { Net.fetch(url, method, headers, body, timeout.toLong(), max, loopback) }
    }
    AsyncFunction("fetchLive") { id: Int, url: String, headers: Map<String, String>, body: ByteArray, timeout: Double, max: Int, loopback: Boolean, promise: Promise ->
      job(promise) { Net.fetch(url, "POST", headers, body, timeout.toLong(), max, loopback) { sendEvent("said", mapOf("id" to id, "text" to it)) } }
    }
    AsyncFunction("pdfText") { data: ByteArray, promise: Promise -> job(promise) {
      PDFBoxResourceLoader.init(context)
      PDDocument.load(data).use { PDFTextStripper().apply { pageEnd = "\u000c" }.getText(it).removeSuffix("\u000c") }
    } }
    // ---- sealed pages, mail connections, calendar, health, voice, widget
    AsyncFunction("runPage") { html: String, script: String, promise: Promise -> job(promise) { Page.run(context, html, script) } }
    AsyncFunction("pdf") { html: String, promise: Promise -> job(promise) { Page.pdf(context, html) } }
    AsyncFunction("wireOpen") { host: String, port: Int, promise: Promise -> job(promise) { Wires.open(host, port) } }
    AsyncFunction("wireWrite") { id: Int, data: ByteArray, promise: Promise -> job(promise) { Wires.write(id, data); null } }
    AsyncFunction("wireRead") { id: Int, promise: Promise -> job(promise) { Wires.read(id) } }
    AsyncFunction("wireClose") { id: Int, promise: Promise -> job(promise) { Wires.close(id); null } }
    Function("lanAddresses") { Wires.addresses() }
    Function("deviceName") { (Settings.Global.getString(context.contentResolver, Settings.Global.DEVICE_NAME) ?: Build.MODEL).take(60) }
    AsyncFunction("lanConnect") { host: String, port: Int, timeout: Int, promise: Promise -> job(promise) { Wires.reach(host, port, timeout) } }
    AsyncFunction("lanListen") { port: Int, promise: Promise -> job(promise) { Wires.listen(port) } }
    AsyncFunction("lanAccept") { id: Int, promise: Promise -> job(promise) { Wires.accept(id) } }
    Function("lanShut") { id: Int -> Wires.shut(id) }
    Function("calendarReady") { Cal.ready(context) }
    AsyncFunction("calendarRead") { from: Double, to: Double, promise: Promise -> job(promise) { Cal.read(context, from.toLong(), to.toLong()) } }
    AsyncFunction("calendarAdd") { title: String, note: String, at: Double, end: Double, promise: Promise -> job(promise) { Cal.add(context, title, note, at.toLong(), end.toLong()); null } }
    AsyncFunction("health") { promise: Promise -> job(promise) { Health.text(context) } }
    AsyncFunction("speak") { text: String, other: String, promise: Promise -> Voice.speak(context, text, other) { promise.resolve(it) } }
    AsyncFunction("play") { sound: ByteArray -> Voice.play(context, sound) }.runOnQueue(Queues.MAIN)
    Function("speaking") { Voice.speaking() }
    Function("stopSpeaking") { Voice.stop() }
    Function("widget") { title: String, lines: String -> Widget.show(context, title, lines) }
    // The system's own speech screen records, so this app never needs the microphone.
    AsyncFunction("listen") { language: String, promise: Promise ->
      listening?.resolve(null); listening = promise
      try {
        appContext.throwingActivity.startActivityForResult(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
          .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language).putExtra(RecognizerIntent.EXTRA_PROMPT, "اتكلم").apply {
            // English words in the middle of Arabic are written as English where the phone can do it.
            if (Build.VERSION.SDK_INT >= 34 && language.startsWith("ar")) putExtra(RecognizerIntent.EXTRA_ENABLE_LANGUAGE_SWITCH, RecognizerIntent.LANGUAGE_SWITCH_BALANCED).putStringArrayListExtra(RecognizerIntent.EXTRA_LANGUAGE_SWITCH_ALLOWED_LANGUAGES, arrayListOf(language, "en-US"))
          }, LISTEN)
      } catch (e: ActivityNotFoundException) { listening = null; promise.reject(CodedException("ERR_VOICE", "التعرف على الصوت مش موجود على الموبايل. ثبّت تطبيق Google.", null)) }
    }
    // The camera app takes the picture, so this app never needs the camera.
    AsyncFunction("takePhoto") { promise: Promise ->
      shooting?.resolve(null); shooting = promise
      try {
        val to = FileProvider.getUriForFile(context, "${context.packageName}.shots", shot)
        appContext.throwingActivity.startActivityForResult(Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, to).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION), SHOOT)
      } catch (e: ActivityNotFoundException) { shooting = null; promise.reject(CodedException("ERR_PHOTO", "مفيش تطبيق كاميرا على الموبايل", null)) }
    }
    AsyncFunction("shrinkPhoto") { data: ByteArray, promise: Promise -> job(promise) { Photo.shrink(data) } }
    OnActivityResult { _, r -> if (r.requestCode == SHOOT) {
      val p = shooting; shooting = null
      if (p != null) if (r.resultCode == Activity.RESULT_OK) job(p) { try { Photo.shrink(shot.readBytes()) } finally { shot.delete() } } else p.resolve(null)
    } else if (r.requestCode == LISTEN) {
      listening?.resolve(if (r.resultCode == Activity.RESULT_OK) r.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull() else null); listening = null
    } }
    // ---- using other apps
    Function("allowApps") { apps: List<String> -> Control.allowed = apps.toSet() }
    Function("hasControl") { try { context.packageManager.getServiceInfo(ComponentName(context, ControlService::class.java), 0); true } catch (_: PackageManager.NameNotFoundException) { false } }
    Function("canControl") { Control.service != null }
    AsyncFunction("installedApps") { promise: Promise -> job(promise) { Control.installed(context) } }
    AsyncFunction("openApp") { app: String, promise: Promise -> job(promise) { Control.open(app) } }
    AsyncFunction("readScreen") { promise: Promise -> job(promise) { Control.screen() } }
    AsyncFunction("aboutItem") { item: Int, promise: Promise -> job(promise) { Control.about(item) } }
    AsyncFunction("act") { kind: String, item: Int, text: String, promise: Promise -> job(promise) { Control.act(kind, item, text) } }
    Function("openControlSettings") { open(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
    Function("openAppInfo") { open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))) }
    AsyncFunction("pickTime") { hour: Int, minute: Int, promise: Promise ->
      val a = appContext.currentActivity
      if (a == null) promise.resolve(null) else {
        var picked: String? = null
        TimePickerDialog(a, { _, h, m -> picked = String.format(java.util.Locale.US, "%02d:%02d", h, m) }, hour, minute, DateFormat.is24HourFormat(a)).apply { setOnDismissListener { promise.resolve(picked) } }.show()
      }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("hideScreen") { on: Boolean -> appContext.currentActivity?.window?.run { if (on) addFlags(WindowManager.LayoutParams.FLAG_SECURE) else clearFlags(WindowManager.LayoutParams.FLAG_SECURE) }; Unit }.runOnQueue(Queues.MAIN)
    Function("notify") { title: String, text: String -> Background.notify(context, title, text) }
    Function("setBackground") { on: Boolean -> Background.set(context.applicationContext, on) }
    Function("unrestricted") { context.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(context.packageName) }
    Function("askUnrestricted") {
      open(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}"))) || open(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
    }
    // Some makers add their own switch for starting in the background.
    Function("openMakerSettings") {
      listOf("com.miui.securitycenter" to "com.miui.permcenter.autostart.AutoStartManagementActivity", "com.coloros.safecenter" to "com.coloros.safecenter.permission.startup.StartupAppListActivity",
        "com.vivo.permissionmanager" to "com.vivo.permissionmanager.activity.BgStartUpManagerActivity", "com.huawei.systemmanager" to "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity",
        "com.hihonor.systemmanager" to "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity").any { (p, a) -> open(Intent().setComponent(ComponentName(p, a))) } ||
        open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")))
    }
  }
}
