package test.sharer;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import java.util.*;

public class Share extends Activity {
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    ArrayList<Uri> l = new ArrayList<>(); ClipData c = null;
    for (String n : new String[] {"Trip.txt", "IMG-1.jpg", "VID-1.mp4"}) { Uri u = Uri.parse("content://test.sharer.files/" + n); l.add(u); if (c == null) c = ClipData.newRawUri("", u); else c.addItem(new ClipData.Item(u)); }
    Intent i = new Intent(Intent.ACTION_SEND_MULTIPLE).setType("*/*").putParcelableArrayListExtra(Intent.EXTRA_STREAM, l).setPackage("app.wakeel.mobile").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
    i.setClipData(c); startActivity(i); finish();
  }
}
