package app.wakeel.core

import android.annotation.SuppressLint
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.bouncycastle.crypto.generators.Argon2BytesGenerator
import org.bouncycastle.crypto.params.Argon2Parameters
import java.io.IOException
import java.util.concurrent.Executors

class WakeelModule : Module() {
  private val context: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  // Long waits must not hold up other calls, so every job gets its own thread.
  private val pool = Executors.newCachedThreadPool()
  private fun job(p: Promise, fn: () -> Any?) = pool.execute {
    try { p.resolve(fn()) } catch (e: ControlError) { p.reject(CodedException(e.code, e.message, null)) } catch (e: Refused) { p.reject(CodedException("ERR_REFUSED", e.message, null)) } catch (e: IOException) { p.reject(CodedException("ERR_NETWORK", "offline", null)) }
    catch (e: Throwable) { p.reject(CodedException("ERR_WAKEEL", e.javaClass.simpleName, null)) }
  }
  private fun open(i: Intent) = try { context.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true } catch (e: RuntimeException) { false }

  @SuppressLint("BatteryLife")
  override fun definition() = ModuleDefinition {
    Name("WakeelNative")
    AsyncFunction("argon2") { password: String, salt: ByteArray, promise: Promise -> job(promise) {
      val out = ByteArray(32)
      Argon2BytesGenerator().apply { init(Argon2Parameters.Builder(Argon2Parameters.ARGON2_id).withVersion(Argon2Parameters.ARGON2_VERSION_13).withMemoryAsKB(65536).withIterations(3).withParallelism(1).withSalt(salt).build()) }
        .generateBytes(password.toByteArray(Charsets.UTF_8), out)
      out
    } }
    AsyncFunction("fetch") { url: String, method: String, headers: Map<String, String>, body: ByteArray?, timeout: Double, max: Int, loopback: Boolean, promise: Promise ->
      job(promise) { Net.fetch(url, method, headers, body, timeout.toLong(), max, loopback) }
    }
    AsyncFunction("pdfText") { data: ByteArray, promise: Promise -> job(promise) {
      PDFBoxResourceLoader.init(context)
      PDDocument.load(data).use { PDFTextStripper().getText(it) }
    } }
    // ---- using other apps
    Function("allowApps") { apps: List<String> -> Control.allowed = apps.toSet() }
    Function("canControl") { Control.service != null }
    AsyncFunction("installedApps") { promise: Promise -> job(promise) { Control.installed(context) } }
    AsyncFunction("openApp") { app: String, promise: Promise -> job(promise) { Control.open(app) } }
    AsyncFunction("readScreen") { promise: Promise -> job(promise) { Control.screen() } }
    AsyncFunction("aboutItem") { item: Int, promise: Promise -> job(promise) { Control.about(item) } }
    AsyncFunction("act") { kind: String, item: Int, text: String, promise: Promise -> job(promise) { Control.act(kind, item, text) } }
    Function("openControlSettings") { open(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
    Function("openAppInfo") { open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))) }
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
