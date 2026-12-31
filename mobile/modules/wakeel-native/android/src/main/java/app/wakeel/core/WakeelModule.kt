package app.wakeel.core

import android.annotation.SuppressLint
import android.app.Activity
import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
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
private const val FILM = 7434
private const val WATCH = 7436
private const val RECORD = 7435
private const val PICK = 7437
private const val HEARD = 10_000_000L
private const val TAKEN = "wakeel_taken"
private val SHARES = setOf(Intent.ACTION_SEND, Intent.ACTION_SEND_MULTIPLE)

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
  private var recording: Promise? = null
  private var picking: Promise? = null
  private val reel get() = File(File(context.cacheDir, "shots").apply { mkdirs() }, "film.mp4")
  private val shot get() = File(File(context.cacheDir, "shots").apply { mkdirs() }, "photo.jpg")
  private val seen get() = File(File(context.cacheDir, "shots").apply { mkdirs() }, "watch.mp4")
  private fun open(i: Intent) = try { context.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true } catch (e: RuntimeException) { false }

  @SuppressLint("BatteryLife")
  override fun definition() = ModuleDefinition {
    Name("WakeelNative")
    Events("said", "shared")
    // Something shared from another app. It waits here until the person is signed in and the screens ask for it.
    OnNewIntent { i -> if (i.action in SHARES) { gift = i; sendEvent("shared", mapOf()) } }
    AsyncFunction("takeShared") { promise: Promise -> job(promise) {
      val first = appContext.currentActivity?.intent?.takeIf { it.action in SHARES && it.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0 && !it.hasExtra(TAKEN) }
      val i = gift ?: first; gift = null; first?.putExtra(TAKEN, true)
      i?.let { Gift.read(context, it) }
    } }
    // The phone's gallery for pictures and its file window for the rest. Both hand over only what the person touches, so no permission is asked for.
    AsyncFunction("pick") { kind: String, many: Boolean, promise: Promise ->
      picking?.resolve(null); picking = promise
      val media = kind != "file"
      val ways = listOfNotNull(
        if (media && Build.VERSION.SDK_INT >= 33) Intent(MediaStore.ACTION_PICK_IMAGES).apply { if (kind == "photo") type = "image/*"; if (many) putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, minOf(24, MediaStore.getPickImagesMaxLimit())) } else null,
        Intent(Intent.ACTION_GET_CONTENT), Intent(Intent.ACTION_OPEN_DOCUMENT),
      ).onEach { if (it.action != MediaStore.ACTION_PICK_IMAGES) {
        it.addCategory(Intent.CATEGORY_OPENABLE).setType(if (kind == "photo") "image/*" else "*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, many)
        if (kind == "media") it.putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("image/*", "video/*"))
      } }
      val a = appContext.throwingActivity
      if (ways.none { try { a.startActivityForResult(it, PICK); true } catch (e: ActivityNotFoundException) { false } catch (e: SecurityException) { false } }) { picking = null; promise.reject(CodedException("ERR_PICK", "مفيش تطبيق معرض أو ملفات على الموبايل. من أي تطبيق فيه الصورة دوس مشاركة واختار وكيلي.", null)) }
    }
    AsyncFunction("readPicked") { uri: String, max: Double, promise: Promise -> job(promise) { Gift.bytes(context, Uri.parse(uri), max.toLong()) } }
    // A picture of any kind and size the phone can open comes out as a light JPEG.
    AsyncFunction("photoPicked") { uri: String, promise: Promise -> job(promise) { Photo.shrink(Gift.bytes(context, Uri.parse(uri), 80_000_000)) } }
    AsyncFunction("lightClip") { uri: String, promise: Promise -> job(promise) { Clip.light(context, Uri.parse(uri)) } }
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
    AsyncFunction("runPage") { html: String, script: String, seconds: Int, promise: Promise -> job(promise) { Page.run(context, html, script, seconds) } }
    AsyncFunction("sayFile") { text: String, man: Boolean, promise: Promise -> job(promise) { Voice.file(context, text, man) } }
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
          .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language).putExtra(RecognizerIntent.EXTRA_PROMPT, "اتكلم براحتك")
          // A pause to think is not the end. Not every phone listens to these, so the app itself waits too.
          .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 4000L).putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 4000L).putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 6000L).apply {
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
    // The phone's own recorder or camera app records, so this app never needs the microphone or the camera.
    AsyncFunction("record") { video: Boolean, promise: Promise ->
      recording?.resolve(null); recording = promise
      try {
        val i = if (video) Intent(MediaStore.ACTION_VIDEO_CAPTURE).putExtra(MediaStore.EXTRA_DURATION_LIMIT, 60).putExtra(MediaStore.EXTRA_OUTPUT, FileProvider.getUriForFile(context, "${context.packageName}.shots", reel)).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION) else Intent(MediaStore.Audio.Media.RECORD_SOUND_ACTION)
        appContext.throwingActivity.startActivityForResult(i, if (video) FILM else RECORD)
      } catch (e: ActivityNotFoundException) { recording = null; promise.reject(CodedException("ERR_RECORD", if (video) "مفيش تطبيق كاميرا على الموبايل" else "مفيش مسجل صوت على الموبايل. سجّل بأي تطبيق وارفع الملف", null)) }
    }
    // A video plays in the phone's own player, which may read this one file until the player is closed.
    AsyncFunction("watch") { data: ByteArray, promise: Promise ->
      try {
        seen.writeBytes(data); val u = FileProvider.getUriForFile(context, "${context.packageName}.shots", seen)
        appContext.throwingActivity.startActivityForResult(Intent(Intent.ACTION_VIEW).setDataAndType(u, "video/mp4").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), WATCH); promise.resolve(true)
      } catch (e: ActivityNotFoundException) { seen.delete(); promise.resolve(false) }
    }
    AsyncFunction("shrinkPhoto") { data: ByteArray, promise: Promise -> job(promise) { Photo.shrink(data) } }
    OnActivityResult { _, r -> if (r.requestCode == SHOOT) {
      val p = shooting; shooting = null
      if (p != null) if (r.resultCode == Activity.RESULT_OK) job(p) { try { Photo.shrink(shot.readBytes()) } finally { shot.delete() } } else p.resolve(null)
    } else if (r.requestCode == PICK) {
      val p = picking; picking = null; val d = r.data
      val all = if (r.resultCode != Activity.RESULT_OK || d == null) listOf() else ((0 until (d.clipData?.itemCount ?: 0)).mapNotNull { d.clipData!!.getItemAt(it).uri }).ifEmpty { listOfNotNull(d.data) }
      if (p != null) if (all.isEmpty()) p.resolve(null) else job(p) { all.map { Gift.about(context, it) } }
    } else if (r.requestCode == WATCH) { seen.delete()
    } else if (r.requestCode == FILM || r.requestCode == RECORD) {
      val p = recording; recording = null
      if (p != null) if (r.resultCode != Activity.RESULT_OK) { reel.delete(); p.resolve(null) } else job(p) {
        try { if (r.requestCode == FILM) { if (reel.length() > 60_000_000) throw Refused("الفيديو أكبر من 60 ميجا. صوّر أقصر"); reel.readBytes() } else r.data?.data?.let { u -> context.contentResolver.openInputStream(u)?.use { s ->
          val out = java.io.ByteArrayOutputStream(); val b = ByteArray(65536)
          while (true) { val n = s.read(b); if (n < 0) break; out.write(b, 0, n); if (out.size() > HEARD) throw Refused("التسجيل طويل. سجّل أقصر") }
          out.toByteArray()
        } } } finally { reel.delete() }
      }
    } else if (r.requestCode == LISTEN) {
      listening?.resolve(if (r.resultCode == Activity.RESULT_OK) r.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull() else null); listening = null
    } }
    // The other app always answers before this one is on the screen again. If it never did, the button that waits for it is freed.
    OnActivityEntersForeground {
      val a = listening; val b = shooting; val c = recording; val d = picking
      if (a != null || b != null || c != null || d != null) Handler(Looper.getMainLooper()).postDelayed({
        if (a != null && a === listening) { listening = null; a.resolve(null) }
        if (b != null && b === shooting) { shooting = null; b.resolve(null) }
        if (c != null && c === recording) { recording = null; c.resolve(null) }
        if (d != null && d === picking) { picking = null; d.resolve(null) }
      }, 3000)
    }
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
    Function("restart") {
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.component?.let { context.startActivity(Intent.makeRestartActivityTask(it)); Runtime.getRuntime().exit(0) }
    }
    AsyncFunction("pickTime") { hour: Int, minute: Int, promise: Promise ->
      val a = appContext.currentActivity
      if (a == null) promise.resolve(null) else {
        var picked: String? = null
        TimePickerDialog(a, { _, h, m -> picked = String.format(java.util.Locale.US, "%02d:%02d", h, m) }, hour, minute, DateFormat.is24HourFormat(a)).apply { setOnDismissListener { promise.resolve(picked) } }.show()
      }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("pickDate") { year: Int, month: Int, day: Int, promise: Promise ->
      val a = appContext.currentActivity
      if (a == null) promise.resolve(null) else {
        var picked: String? = null
        DatePickerDialog(a, { _, y, m, d -> picked = String.format(java.util.Locale.US, "%04d-%02d-%02d", y, m + 1, d) }, year, month - 1, day).apply { setOnDismissListener { promise.resolve(picked) } }.show()
      }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("hideScreen") { on: Boolean -> appContext.currentActivity?.window?.run { if (on) addFlags(WindowManager.LayoutParams.FLAG_SECURE) else clearFlags(WindowManager.LayoutParams.FLAG_SECURE) }; Unit }.runOnQueue(Queues.MAIN)
    // Only the picture in the list of recent apps. Android 13 or newer.
    AsyncFunction("hideRecents") { on: Boolean -> if (Build.VERSION.SDK_INT >= 33) appContext.currentActivity?.setRecentsScreenshotEnabled(!on); Unit }.runOnQueue(Queues.MAIN)
    Function("copy") { text: String -> context.getSystemService(android.content.ClipboardManager::class.java).setPrimaryClip(android.content.ClipData.newPlainText("", text)) }
    AsyncFunction("stayAwake") { on: Boolean -> appContext.currentActivity?.window?.run { if (on) addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }; Unit }.runOnQueue(Queues.MAIN)
    Function("notify") { title: String, text: String, loud: Boolean? -> Background.notify(context, title, text, loud == true) }
    Function("canNotify") { Background.canNotify(context) }
    Function("setBackground") { on: Boolean -> Background.set(context.applicationContext, on) }
    Function("unrestricted") { context.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(context.packageName) }
    Function("askUnrestricted") {
      open(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}"))) || open(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
    }
    // In the app that reads this kind of file. False when there is none.
    Function("view") { name: String, mime: String ->
      val f = java.io.File(context.cacheDir, "shared/" + java.io.File(name).name)
      f.isFile && open(Intent(Intent.ACTION_VIEW).setDataAndType(FileProvider.getUriForFile(context, "${context.packageName}.shots", f), mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
    }
    Function("wakeAt") { at: Double? -> Background.wakeAt(context.applicationContext, at?.toLong()) }
    // The phone itself asks the person. Before Android 13 it is added by hand, so this says false.
    Function("askTile") {
      if (Build.VERSION.SDK_INT < 33) false else try { context.getSystemService(android.app.StatusBarManager::class.java).requestAddTileService(ComponentName(context, TalkTile::class.java), context.getString(R.string.wakeel_tile), android.graphics.drawable.Icon.createWithResource(context, R.drawable.wakeel_mic), context.mainExecutor) { }; true } catch (_: RuntimeException) { false }
    }
    Function("openAssistant") { open(Intent(Settings.ACTION_VOICE_INPUT_SETTINGS)) || open(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)) }
    Function("canBeExact") { Background.canBeExact(context) }
    Function("askExact") { if (Build.VERSION.SDK_INT >= 31) open(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${context.packageName}"))) else false }
    // Some makers add their own switch for starting in the background.
    Function("openMakerSettings") {
      listOf("com.miui.securitycenter" to "com.miui.permcenter.autostart.AutoStartManagementActivity", "com.coloros.safecenter" to "com.coloros.safecenter.permission.startup.StartupAppListActivity",
        "com.vivo.permissionmanager" to "com.vivo.permissionmanager.activity.BgStartUpManagerActivity", "com.huawei.systemmanager" to "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity",
        "com.hihonor.systemmanager" to "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity").any { (p, a) -> open(Intent().setComponent(ComponentName(p, a))) } ||
        open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")))
    }
  }
}
