package app.wakeel.trial;

import android.app.KeyguardManager;
import android.app.Notification;
import android.content.Context;
import android.os.Bundle;
import android.os.Parcelable;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Notes which WhatsApp notifications arrive and how. The words of a message are never kept, and the app has no internet permission. */
public class Ear extends NotificationListenerService {
  static final String KEPT = "seen";
  static volatile boolean on;

  @Override public void onListenerConnected() { on = true; }
  @Override public void onListenerDisconnected() { on = false; }

  @Override public void onNotificationPosted(StatusBarNotification s, RankingMap ranks) {
    String app = s.getPackageName();
    if (!app.equals("com.whatsapp") && !app.equals("com.whatsapp.w4b")) return;
    Notification n = s.getNotification(); Bundle e = n.extras;
    if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0 || (n.flags & Notification.FLAG_ONGOING_EVENT) != 0) return;
    CharSequence title = e.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE), text = e.getCharSequence(Notification.EXTRA_TEXT);
    if (title == null) title = e.getCharSequence(Notification.EXTRA_TITLE);
    if (title == null) return;
    boolean reply = false, photo = false, group = e.getBoolean("android.isGroupConversation");
    if (n.actions != null) for (Notification.Action a : n.actions) reply |= a.getRemoteInputs() != null && a.getRemoteInputs().length > 0;
    Parcelable[] all = e.getParcelableArray(Notification.EXTRA_MESSAGES);
    if (all != null) for (Parcelable p : all) if (p instanceof Bundle) { String type = ((Bundle) p).getString("type"); photo |= type != null && type.startsWith("image/") && ((Bundle) p).get("uri") != null; }
    Ranking r = new Ranking();
    boolean quiet = ranks.getRanking(s.getKey(), r) && r.getImportance() < android.app.NotificationManager.IMPORTANCE_DEFAULT;
    boolean locked = getSystemService(KeyguardManager.class).isKeyguardLocked();
    try {
      add(this, new JSONObject().put("at", new SimpleDateFormat("HH:mm", Locale.US).format(new Date())).put("chat", title.toString()).put("group", group)
        .put("text", text != null && text.length() > 0).put("mention", text != null && text.toString().contains("@")).put("quiet", quiet).put("locked", locked).put("reply", reply).put("photo", photo));
    } catch (JSONException x) { throw new IllegalStateException(x); }
  }

  static synchronized void add(Context c, JSONObject o) throws JSONException {
    JSONArray old = list(c), all = new JSONArray().put(o);
    for (int i = 0; i < Math.min(old.length(), 29); i++) all.put(old.get(i));
    c.getSharedPreferences(KEPT, 0).edit().putString(KEPT, all.toString()).apply();
  }
  static JSONArray list(Context c) { try { return new JSONArray(c.getSharedPreferences(KEPT, 0).getString(KEPT, "[]")); } catch (JSONException e) { return new JSONArray(); } }
}
