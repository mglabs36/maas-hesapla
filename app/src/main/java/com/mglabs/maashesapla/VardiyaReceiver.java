package com.mglabs.maashesapla;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

// Zamanı gelen bildirim / alarm, alarmı kapatma ve telefon açılınca yeniden kurma
public class VardiyaReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent in) {
        String a = in.getAction();
        if (Vardiya.ACT_FIRE.equals(a)) Vardiya.fire(c, in);
        else if (Vardiya.ACT_WIDGET.equals(a)) Vardiya.updateWidgets(c);
        else if (Vardiya.ACT_SNOOZE.equals(a)) Vardiya.snooze(c, in);
        else if (Vardiya.ACT_STOP.equals(a)) {
            AlarmRinger.stop();
            Vardiya.markDone(c, in.getStringExtra("id"));
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            nm.cancel(in.getIntExtra("nid", 0));
            nm.cancel(Vardiya.ONGOING_ID);
            AlarmActivity.closeAll();
        }
        else if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a) || "android.intent.action.TIME_SET".equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a)
                || "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED".equals(a)) {
            Vardiya.schedule(c);
            Vardiya.updateWidgets(c);
        }
    }
}
