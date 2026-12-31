package app.wakeel.core

import android.annotation.SuppressLint
import android.app.Activity
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/** Opens the app listening, as the button on the home screen does. */
private fun talk(c: Context) = Intent(Intent.ACTION_VIEW, Uri.parse("wakeel://talk")).setPackage(c.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

/** Two ways in from outside: text marked in another app, and the phone's own assistant gesture. It shows nothing itself and does nothing with the text but hand it over, where the person picks what is done. */
class Door : Activity() {
  override fun onCreate(saved: Bundle?) {
    super.onCreate(saved)
    val text = if (intent.action == Intent.ACTION_PROCESS_TEXT) intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)?.toString()?.take(20_000) else null
    val app = if (text.isNullOrBlank()) null else packageManager.getLaunchIntentForPackage(packageName)
    try { startActivity(app?.setAction(Intent.ACTION_SEND)?.apply { categories?.toList()?.forEach { removeCategory(it) }; type = "text/plain"; putExtra(Intent.EXTRA_TEXT, text); addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) } ?: talk(this)) } catch (_: RuntimeException) { /* nothing to open */ }
    finish()
  }
}

/** A button in the bar that is pulled down from the top: one touch, then speak. */
class TalkTile : TileService() {
  override fun onStartListening() { qsTile?.run { state = Tile.STATE_INACTIVE; updateTile() } }
  override fun onClick() { if (isLocked) unlockAndRun(::go) else go() }
  @SuppressLint("StartActivityAndCollapseDeprecated")
  private fun go() {
    if (Build.VERSION.SDK_INT >= 34) startActivityAndCollapse(PendingIntent.getActivity(this, 14, talk(this), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
    else @Suppress("DEPRECATION") startActivityAndCollapse(talk(this))
  }
}
