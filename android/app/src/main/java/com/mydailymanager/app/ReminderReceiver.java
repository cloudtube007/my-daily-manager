package com.mydailymanager.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import java.util.Calendar;

public class ReminderReceiver extends BroadcastReceiver {

    public static final String CHANNEL_ID = "myro_reminders_channel_v2";

    @Override
    public void onReceive(Context context, Intent intent) {
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        String repeat = intent.getStringExtra("repeat");
        boolean isEarly = intent.getBooleanExtra("isEarly", false);
        int notifId = intent.getIntExtra("notifId", (int) (System.currentTimeMillis() % 100000));

        if (title == null || title.trim().isEmpty()) {
            title = "MYRO Reminder";
        }
        if (body == null || body.trim().isEmpty()) {
            body = title;
        }

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "MYRO Reminders",
                    NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("Exact alerts for your scheduled MYRO reminders");
                channel.enableVibration(true);
                channel.setVibrationPattern(new long[]{0, 400, 200, 400});
                nm.createNotificationChannel(channel);
            }

            Intent openIntent = new Intent(context, MainActivity.class);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent contentPi = PendingIntent.getActivity(
                context,
                notifId,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setSound(soundUri)
                .setVibrate(new long[]{0, 400, 200, 400})
                .setAutoCancel(true)
                .setContentIntent(contentPi);

            nm.notify(notifId, builder.build());
        }

        // Reschedule final reminder if Daily / Weekly / Monthly
        if (!isEarly && repeat != null && !repeat.isEmpty() && !repeat.equalsIgnoreCase("Does not repeat")) {
            Calendar next = Calendar.getInstance();
            if (repeat.equalsIgnoreCase("Daily")) {
                next.add(Calendar.DAY_OF_YEAR, 1);
            } else if (repeat.equalsIgnoreCase("Weekly")) {
                next.add(Calendar.WEEK_OF_YEAR, 1);
            } else if (repeat.equalsIgnoreCase("Monthly")) {
                next.add(Calendar.MONTH, 1);
            } else {
                return;
            }
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am != null) {
                Intent nextIntent = new Intent(context, ReminderReceiver.class);
                nextIntent.putExtra("title", title);
                nextIntent.putExtra("body", body);
                nextIntent.putExtra("repeat", repeat);
                nextIntent.putExtra("isEarly", false);
                nextIntent.putExtra("notifId", notifId);
                PendingIntent pi = PendingIntent.getBroadcast(
                    context,
                    notifId,
                    nextIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                try {
                    AlarmManager.AlarmClockInfo info = new AlarmManager.AlarmClockInfo(next.getTimeInMillis(), pi);
                    am.setAlarmClock(info, pi);
                } catch (Exception e) {
                    try {
                        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), pi);
                    } catch (Exception ignored) {}
                }
            }
        }
    }
}
