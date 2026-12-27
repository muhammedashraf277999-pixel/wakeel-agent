package app.wakeel.trial;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

public class Main extends Activity {
  private final Handler clock = new Handler(Looper.getMainLooper());
  private final Runnable tick = new Runnable() { public void run() { show(); clock.postDelayed(this, 2000); } };
  private TextView state, seen;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    int pad = (int) (20 * getResources().getDisplayMetrics().density);
    LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); l.setPadding(pad, pad, pad, pad);
    text(l, "تمام، موبايلك قبل التثبيت ✓", 22);
    state = text(l, "", 17);
    button(l, "1. افتح إذن قراءة الإشعارات", () -> open(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)));
    text(l, "لو قالك \"الإعداد مقيّد\": افتح معلومات التطبيق من الزرار اللي تحت، ودوس على التلات نقط فوق، واختار السماح بالإعدادات المقيّدة، وارجع للخطوة 1.", 14);
    button(l, "معلومات التطبيق", () -> open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))));
    text(l, "2. اقفل الشاشة، وخلّي حد يبعت رسالة في جروب مكتوم، ورسالة في جروب عادي. وبعدها افتح هنا وصوّر الشاشة دي.\n\nالتجربة بتسجل اسم الجروب بس، من غير كلام الرسايل، ومعندهاش إذن إنترنت.", 16);
    seen = text(l, "", 16);
    button(l, "امسح القايمة", () -> { getSharedPreferences(Ear.KEPT, 0).edit().clear().apply(); show(); });
    ScrollView s = new ScrollView(this); s.setFitsSystemWindows(true); s.addView(l); setContentView(s);
  }
  @Override protected void onResume() { super.onResume(); clock.post(tick); }
  @Override protected void onPause() { super.onPause(); clock.removeCallbacks(tick); }

  private void open(Intent i) { try { startActivity(i); } catch (ActivityNotFoundException e) { startActivity(new Intent(Settings.ACTION_SETTINGS)); } }
  private TextView text(LinearLayout l, String s, int size) { TextView t = new TextView(this); t.setText(s); t.setTextSize(size); t.setPadding(0, 16, 0, 16); t.setTextIsSelectable(true); l.addView(t); return t; }
  private void button(LinearLayout l, String s, Runnable go) { Button b = new Button(this); b.setText(s); b.setAllCaps(false); b.setTextSize(16); b.setOnClickListener(v -> go.run()); l.addView(b); }

  private void show() {
    String all = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners"), me = new ComponentName(this, Ear.class).flattenToString();
    boolean allowed = all != null && all.contains(me);
    state.setText(allowed ? (Ear.on ? "الإذن مفتوح وشغال ✓" : "الإذن مفتوح، ولسه بيبدأ") : "الإذن لسه مقفول");
    JSONArray l = Ear.list(this); StringBuilder s = new StringBuilder(l.length() == 0 ? "لسه موصلش أي إشعار من واتساب." : "اللي وصل من واتساب:");
    for (int i = 0; i < l.length(); i++) {
      JSONObject o = l.optJSONObject(i); List<String> is = new ArrayList<>();
      is.add(o.optBoolean("group") ? "جروب" : "محادثة"); if (o.optBoolean("quiet")) is.add("من غير صوت"); is.add(o.optBoolean("locked") ? "الشاشة مقفولة" : "الشاشة مفتوحة");
      is.add(o.optBoolean("text") ? "النص وصل" : "من غير نص"); if (o.optBoolean("mention")) is.add("فيها منشن"); if (o.optBoolean("photo")) is.add("الصورة وصلت"); is.add(o.optBoolean("reply") ? "ينفع يترد" : "مفيش زرار رد");
      s.append("\n\n").append(o.optString("at")).append("  ").append(o.optString("chat")).append("\n").append(String.join("، ", is));
    }
    if (!s.toString().contentEquals(seen.getText())) seen.setText(s);
  }
}
