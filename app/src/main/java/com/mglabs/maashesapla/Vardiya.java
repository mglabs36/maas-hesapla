package com.mglabs.maashesapla;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

// Vardiyalarım: bildirim ve alarm zamanlama, widget verisi. Hesap motoruyla ilgisi yoktur.
public final class Vardiya {
    static final String PREFS = "vardiya";
    static final String CH_NOTIF = "vardiya";
    static final String CH_ALARM = "vardiya_alarm";
    static final String ACT_FIRE = "com.mglabs.maashesapla.VARDIYA_FIRE";
    static final String ACT_STOP = "com.mglabs.maashesapla.VARDIYA_STOP";
    static final String ACT_SNOOZE = "com.mglabs.maashesapla.VARDIYA_SNOOZE";
    static final String ACT_WIDGET = "com.mglabs.maashesapla.VARDIYA_WIDGET";
    static final String CH_LIVE = "vardiya_alarm_live";
    static final int ONGOING_ID = 777001;

    private Vardiya() { }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CH_NOTIF) == null) {
            NotificationChannel ch = new NotificationChannel(CH_NOTIF, "Vardiya hatırlatmaları", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Vardiyalarından önce gelen bildirimler");
            nm.createNotificationChannel(ch);
        }
        if (nm.getNotificationChannel(CH_LIVE) == null) {
            NotificationChannel ch = new NotificationChannel(CH_LIVE, "Çalan alarm", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Alarm ekranı açıkken gösterilen sessiz bildirim");
            ch.setSound(null, null);
            ch.enableVibration(false);
            ch.setBypassDnd(true);
            nm.createNotificationChannel(ch);
        }
        if (nm.getNotificationChannel(CH_ALARM) == null) {
            NotificationChannel ch = new NotificationChannel(CH_ALARM, "Vardiya alarmı", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Vardiyadan önce uyandıran alarm (kapatana kadar çalar)");
            Uri u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (u == null) u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            ch.setSound(u, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[]{0, 800, 600, 800, 600, 800});
            ch.setBypassDnd(true);
            nm.createNotificationChannel(ch);
        }
    }

    // Seçilen alarm sesi için kanal (Android'de kanalın sesi sonradan değişmez; her ses kendi kanalını kullanır)
    static String alarmChannel(Context c, String sound) {
        if (sound == null || sound.isEmpty() || "default".equals(sound)) return CH_ALARM;
        String id = CH_ALARM + "_" + Integer.toHexString(sound.hashCode());
        if (Build.VERSION.SDK_INT < 26) return id;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(id) == null) {
            for (NotificationChannel old : nm.getNotificationChannels()) {
                if (old.getId().startsWith(CH_ALARM + "_") && !old.getId().equals(id)) nm.deleteNotificationChannel(old.getId());
            }
            NotificationChannel ch = new NotificationChannel(id, "Vardiya alarmı", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Vardiyadan önce uyandıran alarm (kapatana kadar çalar)");
            ch.setSound(Uri.parse(sound), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[]{0, 800, 600, 800, 600, 800});
            ch.setBypassDnd(true);
            nm.createNotificationChannel(ch);
        }
        return id;
    }

    private static Intent extras(Intent i, JSONObject n, boolean alarm) {
        i.putExtra("id", n.optString("id"));
        i.putExtra("title", n.optString("title", "Vardiya"));
        i.putExtra("body", n.optString("body", ""));
        i.putExtra("sub", n.optString("sub", ""));
        i.putExtra("code", n.optString("code", ""));
        i.putExtra("color", n.optString("color", ""));
        i.putExtra("alarm", alarm);
        i.putExtra("snooze", n.optInt("snooze", 0));
        i.putExtra("sound", n.optString("sound", "default"));
        i.putExtra("vol", n.optInt("vol", 100));
        i.putExtra("team", n.optString("team", ""));
        i.putExtra("teamT", n.optString("teamT", ""));
        i.putExtra("cap", n.optString("cap", ""));
        i.putExtra("ramp", n.optBoolean("ramp", false));
        i.putExtra("vib", n.optBoolean("vib", true));
        return i;
    }

    /** Alarm ekranını açan PendingIntent (AlarmManager doğrudan açar; kilit ekranında da) */
    static PendingIntent alarmScreen(Context c, int req, Intent src) {
        Intent i = new Intent(c, AlarmActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS);
        if (src != null) i.putExtras(src);
        i.setData(Uri.parse("vardiya://act/" + req));
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Alarmı kur: telefonun çalar saati olarak kaydedilir; zamanı gelince alarm servisi çalar ve tam ekran alarm açılır */
    static void setAlarm(Context c, long at, Intent data, int req) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        Intent bi = new Intent(c, VardiyaReceiver.class).setAction(ACT_FIRE).putExtras(data).setData(Uri.parse("vardiya://b/" + req)).addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
        PendingIntent x = PendingIntent.getBroadcast(c, req, bi, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (canExact(c)) {
            Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("tab", "shift");
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, PendingIntent.getActivity(c, 9, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)), x);
        } else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, x);
    }

    private static PendingIntent pi(Context c, int req, JSONObject n, boolean alarm) {
        Intent i = new Intent(c, VardiyaReceiver.class).setAction(ACT_FIRE);
        i.putExtra("id", n.optString("id"));
        i.putExtra("title", n.optString("title", "Vardiya"));
        i.putExtra("body", n.optString("body", ""));
        i.putExtra("sub", n.optString("sub", ""));
        i.putExtra("code", n.optString("code", ""));
        i.putExtra("color", n.optString("color", ""));
        i.putExtra("alarm", alarm);
        i.putExtra("snooze", n.optInt("snooze", 0));
        i.putExtra("sound", n.optString("sound", "default"));
        i.setData(Uri.parse("vardiya://" + (alarm ? "a" : "n") + "/" + req));
        return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static boolean canExact(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        return Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
    }

    // Sayfadan gelen planı kaydet ve tüm bildirim / alarmları yeniden kur
    private static final java.util.concurrent.ExecutorService WORK = java.util.concurrent.Executors.newSingleThreadExecutor();
    static void sync(Context c, String json, Runnable bitince) {
        prefs(c).edit().putString("plan", json).apply();
        // yüzlerce alarmı kurmak sayfayı bekletmesin
        WORK.execute(() -> {
            try { schedule(c); updateWidgets(c); } catch (Throwable ignored) { }
            if (bitince != null) bitince.run();
        });
    }

    /** Son kurulumda telefona gerçekten verilen bildirim ve alarm sayısı */
    static volatile int kuruluN = 0, kuruluA = 0;

    static synchronized void schedule(Context c) {
        kuruluN = 0; kuruluA = 0;
        channels(c);
        AlarmManager am = c.getSystemService(AlarmManager.class);
        SharedPreferences p = prefs(c);
        int old = p.getInt("count", 0);
        for (int k = 0; k < old; k++) {
            for (boolean a : new boolean[]{false, true}) {
                Intent i = new Intent(c, VardiyaReceiver.class).setAction(ACT_FIRE).setData(Uri.parse("vardiya://" + (a ? "a" : "n") + "/" + (a ? 5000 + k : 1000 + k)));
                PendingIntent x = PendingIntent.getBroadcast(c, a ? 5000 + k : 1000 + k, i, PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
                if (x != null) { am.cancel(x); x.cancel(); }
            }
            Intent bi = new Intent(c, VardiyaReceiver.class).setAction(ACT_FIRE).setData(Uri.parse("vardiya://b/" + (6000 + k)));
            PendingIntent bx = PendingIntent.getBroadcast(c, 6000 + k, bi, PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
            if (bx != null) { am.cancel(bx); bx.cancel(); }
            Intent ai = new Intent(c, AlarmActivity.class).setData(Uri.parse("vardiya://act/" + (5000 + k)));
            PendingIntent ax = PendingIntent.getActivity(c, 5000 + k, ai, PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
            if (ax != null) { am.cancel(ax); ax.cancel(); }
        }
        int count = 0;
        try {
            JSONObject plan = new JSONObject(p.getString("plan", "{}"));
            long now = System.currentTimeMillis();
            boolean exact = canExact(c);
            JSONArray ns = plan.optJSONArray("notifs");
            JSONArray as = plan.optJSONArray("alarms");
            int nn = ns == null ? 0 : Math.min(ns.length(), 400);
            int na = as == null ? 0 : Math.min(as.length(), 400);
            for (int k = 0; k < nn; k++) {
                JSONObject n = ns.getJSONObject(k);
                long at = n.optLong("at", 0);
                if (at <= now) continue;
                PendingIntent x = pi(c, 1000 + k, n, false);
                if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, x); else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, x);
                kuruluN++;
            }
            for (int k = 0; k < na; k++) {
                JSONObject n = as.getJSONObject(k);
                long at = n.optLong("at", 0);
                if (at <= now) continue;
                setAlarm(c, at, extras(new Intent(), n, true), 6000 + k);
                kuruluA++;
            }
            count = Math.max(nn, na);
        } catch (Exception ignored) { }
        p.edit().putInt("count", count).apply();
    }

    /** Plandaki renk adı (gündüz, gece, izin…) ya da #rrggbb; tanınmazsa verilen renk */
    static int renk(String c, int yoksa) {
        if (c == null) return yoksa;
        switch (c) {
            case "day": return 0xFFF2D28B;
            case "night": return 0xFFB9C1EC;
            case "mid": return 0xFFA9DAD2;
            case "leave": return 0xFFB4DFC0;
            case "sick": return 0xFFF0B9B6;
            case "unpaid": return 0xFFF2C6A6;
            case "h24": return 0xFFF0BE93;
            default:
        }
        try { if (c.startsWith("#")) return Color.parseColor(c); } catch (Exception ignored) { }
        return yoksa;
    }

    static String ekipBaslik(Intent in) {
        String t = in.getStringExtra("teamT");
        return t == null || t.isEmpty() ? "Çalışacağın ekip" : t;
    }

    static Bitmap badge(String code, String color) {
        int S = 192;
        Bitmap b = Bitmap.createBitmap(S, S, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        int col = Color.parseColor("#46699C");
        col = renk(color, col);
        p.setColor(col);
        cv.drawCircle(S / 2f, S / 2f, S / 2f, p);
        p.setColor(Color.parseColor("#1B1B1B"));
        p.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        String t = code == null || code.isEmpty() ? "V" : code;
        p.setTextSize(t.length() > 2 ? 64 : 96);
        p.setTextAlign(Paint.Align.CENTER);
        Paint.FontMetrics fm = p.getFontMetrics();
        cv.drawText(t, S / 2f, S / 2f - (fm.ascent + fm.descent) / 2, p);
        return b;
    }

    
    static void markDone(Context c, String id) {
        if (id == null) return;
        SharedPreferences.Editor e = prefs(c).edit();
        // eski kapatma kayıtları birikmesin
        for (java.util.Map.Entry<String, ?> x : prefs(c).getAll().entrySet())
            if (x.getKey().startsWith("done_") && x.getValue() instanceof Long && System.currentTimeMillis() - (Long) x.getValue() > 86400000L) e.remove(x.getKey());
        e.putLong("done_" + id, System.currentTimeMillis()).apply();
    }
    static boolean isDone(Context c, String id) {
        long t = prefs(c).getLong("done_" + id, 0);
        return t > 0 && System.currentTimeMillis() - t < 10 * 60 * 1000L;
    }

    static Notification canli(Context c, Intent in) {
        channels(c);
        int nid = (in.getStringExtra("id") == null ? "x" : in.getStringExtra("id")).hashCode();
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH_LIVE) : new Notification.Builder(c);
        PendingIntent screen = alarmScreen(c, 4999, in);
        b.setSmallIcon(R.drawable.ic_mono).setContentTitle(in.getStringExtra("title")).setContentText(in.getStringExtra("body"))
                .setStyle(new Notification.BigTextStyle().bigText(in.getStringExtra("body")))
                .setCategory(Notification.CATEGORY_ALARM).setOngoing(true).setContentIntent(screen).setFullScreenIntent(screen, true)
                .setLargeIcon(badge(in.getStringExtra("code"), in.getStringExtra("color"))).setVisibility(Notification.VISIBILITY_PUBLIC)
                .setColor(Color.parseColor("#46699C"));
        Intent stop = new Intent(c, VardiyaReceiver.class).setAction(ACT_STOP).putExtra("nid", nid).putExtra("id", in.getStringExtra("id"));
        b.addAction(new Notification.Action.Builder(null, "Kapat", PendingIntent.getBroadcast(c, ONGOING_ID, stop, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build());
        int sz = in.getIntExtra("snooze", 0);
        if (sz > 0) {
            Intent sn = new Intent(c, VardiyaReceiver.class).setAction(ACT_SNOOZE).putExtras(in).putExtra("nid", nid).setData(Uri.parse("vardiya://so/" + nid));
            b.addAction(new Notification.Action.Builder(null, "Ertele (" + sz + " dk)", PendingIntent.getBroadcast(c, ONGOING_ID + 1, sn, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build());
        }
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    static void fire(Context c, Intent in) {
        channels(c);
        boolean alarm = in.getBooleanExtra("alarm", false);
        if (alarm && in.getStringExtra("id") != null && (in.getStringExtra("id").equals(AlarmRinger.activeId) || isDone(c, in.getStringExtra("id")))) return; // zaten çalıyor ya da kapatıldı
        if (alarm) {
            try { AlarmService.baslat(c, in); return; } catch (Exception ignored) { /* servis açılamazsa aşağıdaki sesli bildirim çalar */ }
        }
        String title = in.getStringExtra("title");
        String body = in.getStringExtra("body");
        int nid = (in.getStringExtra("id") == null ? "x" : in.getStringExtra("id")).hashCode();
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("tab", "shift");
        PendingIntent pOpen = PendingIntent.getActivity(c, nid, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String ch = alarm ? alarmChannel(c, in.getStringExtra("sound")) : CH_NOTIF;
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, ch) : new Notification.Builder(c);
        String sub = in.getStringExtra("sub");
        b.setSmallIcon(R.drawable.ic_mono).setContentTitle(title).setContentText(sub != null && !sub.isEmpty() ? sub : body).setAutoCancel(true).setContentIntent(pOpen)
                .setCategory(alarm ? Notification.CATEGORY_ALARM : Notification.CATEGORY_REMINDER)
                .setStyle(new Notification.BigTextStyle().setBigContentTitle(title).bigText((sub != null && !sub.isEmpty() ? sub + "\n" : "") + (body == null ? "" : body)
                        + (in.getStringExtra("team") != null && !in.getStringExtra("team").isEmpty() ? "\n" + ekipBaslik(in) + ": " + in.getStringExtra("team") : "")))
                .setVisibility(Notification.VISIBILITY_PUBLIC).setColor(Color.parseColor("#46699C")).setShowWhen(true);
        if (in.getStringExtra("code") != null && !in.getStringExtra("code").isEmpty()) b.setLargeIcon(badge(in.getStringExtra("code"), in.getStringExtra("color")));
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_MAX);
        if (alarm) {
            Intent stop = new Intent(c, VardiyaReceiver.class).setAction(ACT_STOP).putExtra("nid", nid);
            PendingIntent pStop = PendingIntent.getBroadcast(c, nid, stop, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            int sz = in.getIntExtra("snooze", 0);
            if (sz > 0) {
                Intent sn = new Intent(c, VardiyaReceiver.class).setAction(ACT_SNOOZE).putExtras(in).putExtra("nid", nid)
                        .setData(Uri.parse("vardiya://s/" + nid));
                PendingIntent pSn = PendingIntent.getBroadcast(c, nid + 1, sn, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                b.addAction(new Notification.Action.Builder(null, "Ertele (" + sz + " dk)", pSn).build());
            }
            b.addAction(new Notification.Action.Builder(null, "Kapat", pStop).build());
            b.setDeleteIntent(pStop);
            PendingIntent screen = alarmScreen(c, 4998, in);
            b.setContentIntent(screen);
            b.setFullScreenIntent(screen, true);
            b.setOngoing(true);
            try { c.startActivity(new Intent(c, AlarmActivity.class).putExtras(in).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignored) { }
        }
        Notification n = b.build();
        if (alarm) n.flags |= Notification.FLAG_INSISTENT; // kapatana kadar çalsın
        try { c.getSystemService(NotificationManager.class).notify(nid, n); } catch (SecurityException ignored) { }
        updateWidgets(c);
    }

    // Ertele: alarmı kapatır, seçilen dakika sonra yeniden çaldırır
    static void snooze(Context c, Intent in) {
        AlarmRinger.stop();
        markDone(c, in.getStringExtra("id"));
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.cancel(in.getIntExtra("nid", 0));
        nm.cancel(ONGOING_ID);
        String id = in.getStringExtra("id");
        nm.cancel((id == null ? "x" : id).hashCode());
        int mins = Math.max(1, in.getIntExtra("snooze", 5));
        long at = System.currentTimeMillis() + mins * 60000L;
        Intent d = new Intent().putExtras(in);
        d.putExtra("id", (id == null ? "x" : id) + "z" + (System.currentTimeMillis() / 1000));
        d.putExtra("body", "Ertelendi · " + mins + " dk · " + (in.getStringExtra("body") == null ? "" : in.getStringExtra("body")));
        int r = 7000 + (Math.abs((id == null ? "x" : id).hashCode()) & 0x3ff);
        setAlarm(c, at, d, r + 1100);
        AlarmActivity.closeAll();
    }

    static void updateWidgets(Context c) {
        try {
            AppWidgetManager wm = AppWidgetManager.getInstance(c);
            if (wm == null) return;
            int[] ids = wm.getAppWidgetIds(new ComponentName(c, VardiyaWidget.class));
            if (ids.length > 0) VardiyaWidget.update(c, wm, ids);
        } catch (Exception ignored) { }
    }

    /** Vardiya başlayınca, bitince ve gece yarısı widget kendini yeniler */
    static void widgetAt(Context c, long at) {
        Intent i = new Intent(c, VardiyaReceiver.class).setAction(ACT_WIDGET);
        PendingIntent x = PendingIntent.getBroadcast(c, 8, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        try { c.getSystemService(AlarmManager.class).set(AlarmManager.RTC, at, x); } catch (Exception ignored) { }
    }
}
