package app.wakeel.core

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews

/** Shows what is next. The text lives only in memory and on the home screen, never in a plain file. */
class Widget : AppWidgetProvider() {
  override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) { m.updateAppWidget(ids, view(c)) }
  companion object {
    private var title = "وكيلي"; private var lines = "افتح التطبيق"
    private fun go(c: Context, n: Int, path: String) = PendingIntent.getActivity(c, n, Intent(Intent.ACTION_VIEW, Uri.parse("wakeel://$path")).setPackage(c.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    private fun view(c: Context) = RemoteViews(c.packageName, R.layout.wakeel_widget).apply {
      setTextViewText(R.id.wakeel_title, title); setTextViewText(R.id.wakeel_lines, lines)
      setOnClickPendingIntent(R.id.wakeel_root, go(c, 11, "")); setOnClickPendingIntent(R.id.wakeel_new, go(c, 12, "new")); setOnClickPendingIntent(R.id.wakeel_talk, go(c, 13, "new?talk=1"))
    }
    fun show(c: Context, t: String, l: String) {
      title = t; lines = l.ifEmpty { "افتح التطبيق" }
      AppWidgetManager.getInstance(c)?.updateAppWidget(ComponentName(c, Widget::class.java), view(c))
    }
  }
}
