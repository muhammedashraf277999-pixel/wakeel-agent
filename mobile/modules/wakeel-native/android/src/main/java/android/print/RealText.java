package android.print;

import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import java.io.File;
import java.util.function.Consumer;

/** Prints a page to a file the way the phone's print screen does, so words stay words. It sits in this package because the two callbacks can only be made from here. */
public final class RealText {
  private RealText() {}
  public static void print(PrintDocumentAdapter from, File to, Consumer<Throwable> done) {
    PrintAttributes a4 = new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4)
      .setResolution(new PrintAttributes.Resolution("pdf", "pdf", 300, 300)).setMinMargins(new PrintAttributes.Margins(620, 620, 620, 620)).build();
    from.onStart();
    from.onLayout(null, a4, new CancellationSignal(), new PrintDocumentAdapter.LayoutResultCallback() {
      @Override public void onLayoutFailed(CharSequence why) { done.accept(new RuntimeException("layout")); }
      @Override public void onLayoutCancelled() { done.accept(new RuntimeException("layout")); }
      @Override public void onLayoutFinished(PrintDocumentInfo info, boolean changed) {
        try {
          ParcelFileDescriptor out = ParcelFileDescriptor.open(to, ParcelFileDescriptor.MODE_READ_WRITE | ParcelFileDescriptor.MODE_CREATE | ParcelFileDescriptor.MODE_TRUNCATE);
          from.onWrite(new PageRange[] { PageRange.ALL_PAGES }, out, new CancellationSignal(), new PrintDocumentAdapter.WriteResultCallback() {
            private void end(Throwable why) { try { out.close(); } catch (java.io.IOException ignored) { } from.onFinish(); done.accept(why); }
            @Override public void onWriteFinished(PageRange[] pages) { end(pages.length == 0 ? new RuntimeException("write") : null); }
            @Override public void onWriteFailed(CharSequence why) { end(new RuntimeException("write")); }
            @Override public void onWriteCancelled() { end(new RuntimeException("write")); }
          });
        } catch (Throwable e) { done.accept(e); }
      }
    }, new Bundle());
  }
}
