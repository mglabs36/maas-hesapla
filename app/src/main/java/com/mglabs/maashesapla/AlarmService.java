package com.mglabs.maashesapla;

import android.app.Notification;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.IBinder;

/** Çalan alarm: ses ön plan servisinden gelir; ekran kapalıyken, uygulama bellekten atılmışken de çalar. */
public class AlarmService extends Service {
    private static AlarmService cur;

    @Override
    public IBinder onBind(Intent i) { return null; }

    static void baslat(Context c, Intent in) {
        c.startForegroundService(new Intent(c, AlarmService.class).putExtras(in));
    }

    @Override
    public int onStartCommand(Intent in, int flags, int startId) {
        cur = this;
        Intent d = in == null ? new Intent() : in;
        Notification n = Vardiya.canli(this, d);
        startForeground(Vardiya.ONGOING_ID, n);
        String id = d.getStringExtra("id");
        if (id == null || Vardiya.isDone(this, id)) { stopSelf(); return START_NOT_STICKY; }
        if (!id.equals(AlarmRinger.activeId))
            AlarmRinger.start(this, id, d.getStringExtra("sound"), d.getIntExtra("vol", 100), d.getBooleanExtra("ramp", false), d.getBooleanExtra("vib", true));
        Vardiya.updateWidgets(this);
        return START_REDELIVER_INTENT;
    }

    /** kalsin: ses süresi doldu, bildirim kapatılana kadar durur */
    static void bitir(boolean kalsin) {
        AlarmService s = cur;
        cur = null;
        if (s == null) return;
        try { s.stopForeground(kalsin ? STOP_FOREGROUND_DETACH : STOP_FOREGROUND_REMOVE); } catch (Exception ignored) { }
        s.stopSelf();
    }

    @Override
    public void onDestroy() { if (cur == this) cur = null; super.onDestroy(); }
}
