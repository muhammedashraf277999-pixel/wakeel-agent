package app.wakeel.core

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.SystemClock
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

object Background {
  private const val PREFS = "wakeel-background"
  fun isOn(c: Context) = c.getSharedPreferences(PREFS, 0).getBoolean("on", false)
  fun set(c: Context, on: Boolean) {
    c.getSharedPreferences(PREFS, 0).edit().putBoolean("on", on).apply()
    if (on) start(c) else { alarm(c).cancel(wake(c)); alarm(c).cancel(wake(c, 2)); c.stopService(Intent(c, AgentService::class.java)) }
  }
  fun start(c: Context) {
    watch(c)
    // Android can refuse a start from the background when battery saving still applies. The next alarm or app open tries again.
    val i = Intent(c, AgentService::class.java)
    try { ContextCompat.startForegroundService(c, i) } catch (e: RuntimeException) {
      // An alarm still lets a plain service run for a moment, which is enough to show what is due.
      try { c.startService(i) } catch (e: RuntimeException) { Log.w("wakeel", "background start refused") }
    }
  }
  private fun alarm(c: Context) = c.getSystemService(AlarmManager::class.java)
  private fun wake(c: Context, id: Int = 1) = PendingIntent.getBroadcast(c, id, Intent(c, WakeReceiver::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  /** Brings the service back within minutes if the system stopped it, also while the phone sleeps. */
  fun watch(c: Context) = alarm(c).setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + 10 * 60_000, wake(c))

  fun canBeExact(c: Context) = Build.VERSION.SDK_INT < 31 || alarm(c).canScheduleExactAlarms()
  /** Wakes the phone for the next thing that has a time. To the minute when the person allowed it, else when Android next lets it. */
  fun wakeAt(c: Context, at: Long?) {
    val w = wake(c, 2)
    if (at == null || !isOn(c)) return alarm(c).cancel(w)
    try { if (canBeExact(c)) return alarm(c).setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, w) } catch (e: SecurityException) { Log.w("wakeel", "exact alarm refused") } // taken back in this very moment
    alarm(c).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, w)
  }

  fun notice(c: Context, channel: String, title: String, text: String?): Notification {
    val m = c.getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= 26) {
      m.createNotificationChannel(NotificationChannel("work", "وكيلي شغال", NotificationManager.IMPORTANCE_MIN).apply { setShowBadge(false) })
      m.createNotificationChannel(NotificationChannel("results", "النتائج وطلبات الموافقة", NotificationManager.IMPORTANCE_DEFAULT))
      m.createNotificationChannel(NotificationChannel("alerts", "تنبيهات بميعاد: الدوا والمواعيد", NotificationManager.IMPORTANCE_HIGH).apply { enableVibration(true) })
    }
    val open = c.packageManager.getLaunchIntentForPackage(c.packageName)?.let { PendingIntent.getActivity(c, 0, it, PendingIntent.FLAG_IMMUTABLE) }
    return NotificationCompat.Builder(c, channel).setSmallIcon(R.drawable.wakeel_bolt).setColor(0xFF0F7A5A.toInt()).setContentTitle(title).setContentText(text)
      .setStyle(NotificationCompat.BigTextStyle().bigText(text)).setContentIntent(open).setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setOngoing(channel == "work").setAutoCancel(channel != "work").setSilent(channel == "work")
      .apply { if (channel == "alerts") { setCategory(NotificationCompat.CATEGORY_REMINDER); priority = NotificationCompat.PRIORITY_HIGH; setDefaults(NotificationCompat.DEFAULT_ALL) } }.build()
  }
  /** False when Android shows nothing of this app, or nothing of its alerts. */
  fun canNotify(c: Context): Boolean {
    val m = NotificationManagerCompat.from(c)
    return m.areNotificationsEnabled() && m.getNotificationChannelCompat("alerts")?.importance != NotificationManagerCompat.IMPORTANCE_NONE
  }
  /** `loud` is for what has a minute of its own: it comes over the screen with a sound. */
  fun notify(c: Context, title: String, text: String, loud: Boolean) {
    val m = NotificationManagerCompat.from(c)
    if (m.areNotificationsEnabled()) try { m.notify((SystemClock.elapsedRealtime() % 1_000_000).toInt() + 10, notice(c, if (loud) "alerts" else "results", title, text)) } catch (e: SecurityException) { Log.w("wakeel", "notifications are off") }
  }
}

/** Keeps the engine running with the screen off. The parent class holds the wake lock. */
class AgentService : HeadlessJsTaskService() {
  private var started = false
  // With every start, because one that was refused may be allowed the next time. Android refuses it when it brings a killed
  // service back by itself, which then works for as long as it may, instead of crashing.
  private fun front() = try {
    ServiceCompat.startForeground(this, 1, Background.notice(this, "work", "وكيلي شغال", "بينفذ مهامك في مواعيدها"), if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0)
  } catch (e: IllegalStateException) { Log.w("wakeel", "foreground refused"); Unit }
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    front()
    if (!started) { started = true; startTask(HeadlessJsTaskConfig("WakeelEngine", Arguments.createMap(), 0, true)) }
    return START_STICKY
  }
}

class WakeReceiver : BroadcastReceiver() {
  override fun onReceive(c: Context, i: Intent) { if (Background.isOn(c)) Background.start(c) }
}
