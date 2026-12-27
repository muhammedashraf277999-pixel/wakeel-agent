package app.wakeel.trial.test;

import android.app.*;
import android.content.Intent;
import android.os.Bundle;

public class Post extends Activity {
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    NotificationManager m = getSystemService(NotificationManager.class); m.createNotificationChannel(new NotificationChannel("silent", "Silent", NotificationManager.IMPORTANCE_LOW));
    PendingIntent p = PendingIntent.getActivity(this, 0, new Intent(this, Post.class), PendingIntent.FLAG_MUTABLE);
    m.notify(1, new Notification.Builder(this, "silent").setSmallIcon(android.R.drawable.ic_dialog_email)
      .setStyle(new Notification.MessagingStyle(new Person.Builder().setName("me").build()).setConversationTitle("Trip").setGroupConversation(true).addMessage("hi @me", 1L, new Person.Builder().setName("Mona").build()))
      .addAction(new Notification.Action.Builder(null, "Reply", p).addRemoteInput(new RemoteInput.Builder("r").build()).build()).build());
    finish();
  }
}
