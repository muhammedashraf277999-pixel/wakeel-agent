package test.sharer;

import android.content.*;
import android.database.*;
import android.graphics.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.*;
import java.nio.charset.StandardCharsets;

public class Files extends ContentProvider {
  public boolean onCreate() { return true; }
  public Cursor query(Uri u, String[] p, String s, String[] a, String o) { MatrixCursor c = new MatrixCursor(new String[] {"_display_name"}); c.addRow(new Object[] {u.getLastPathSegment()}); return c; }
  public String getType(Uri u) { String n = u.getLastPathSegment(); return n.endsWith("txt") ? "text/plain" : n.endsWith("jpg") ? "image/jpeg" : "video/mp4"; }
  public ParcelFileDescriptor openFile(Uri u, String m) throws FileNotFoundException {
    File f = new File(getContext().getCacheDir(), u.getLastPathSegment());
    try (FileOutputStream o = new FileOutputStream(f)) {
      if (f.getName().endsWith("txt")) o.write("27/12/2026, 17:30 - Ahmed: paid 300 for lunch\n27/12/2026, 17:41 - Sara: IMG-1.jpg (file attached)\n".getBytes(StandardCharsets.UTF_8));
      else if (f.getName().endsWith("jpg")) { Bitmap b = Bitmap.createBitmap(3000, 2000, Bitmap.Config.ARGB_8888); Canvas c = new Canvas(b); c.drawColor(Color.WHITE); Paint p = new Paint(); p.setTextSize(300); c.drawText("TOTAL 450", 300, 1000, p); b.compress(Bitmap.CompressFormat.JPEG, 90, o); }
      else o.write(new byte[1000]);
    } catch (IOException e) { throw new FileNotFoundException(e.getMessage()); }
    return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
  }
  public Uri insert(Uri u, ContentValues v) { return null; } public int delete(Uri u, String s, String[] a) { return 0; } public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
