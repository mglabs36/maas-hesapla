package com.mglabs.maashesapla;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;

/** Alarm sesi ve titreşimi (tam ekran alarm açıkken çalar). */
final class AlarmRinger {
    static String activeId;
    private static MediaPlayer mp;
    private static Vibrator vib;
    private static PowerManager.WakeLock wl;
    private static final Handler H = new Handler(Looper.getMainLooper());
    private static float vol = 0.25f;
    private static int prevVol = -1;
    private static Context app;

    private AlarmRinger() { }

    static synchronized void start(Context c, String id, String sound) { start(c, id, sound, 100, false, true); }

    static synchronized void start(Context c, String id, String sound, int volPct, boolean ramp) { start(c, id, sound, volPct, ramp, true); }

    static synchronized void start(Context c, String id, String sound, int volPct, boolean ramp, boolean vibOn) {
        sustur();
        activeId = id;
        Context a = c.getApplicationContext();
        app = a;
        try {
            PowerManager pm = a.getSystemService(PowerManager.class);
            wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mgsec:alarm");
            wl.acquire(10 * 60 * 1000L);
        } catch (Exception ignored) { }
        // telefonun alarm ses düzeyini seçilen seviyeye getir (kapanınca eski hâline döner)
        try {
            AudioManager am = a.getSystemService(AudioManager.class);
            int max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
            prevVol = am.getStreamVolume(AudioManager.STREAM_ALARM);
            int want = Math.max(1, Math.round(max * Math.max(30, Math.min(100, volPct)) / 100f));
            am.setStreamVolume(AudioManager.STREAM_ALARM, want, 0);
        } catch (Exception ignored) { prevVol = -1; }
        Uri u = null;
        if (sound != null && sound.startsWith("content:")) u = Uri.parse(sound);
        if (u == null) u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (u == null) u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        try {
            mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            mp.setDataSource(a, u);
            mp.setLooping(true);
            mp.prepare();
            vol = ramp ? 0.2f : 1f;
            mp.setVolume(vol, vol);
            mp.start();
            // isteğe bağlı: ses 15 saniyede yavaşça yükselir
            if (ramp) H.postDelayed(new Runnable() {
                @Override public void run() {
                    if (mp == null) return;
                    vol = Math.min(1f, vol + 0.08f);
                    try { mp.setVolume(vol, vol); } catch (Exception ignored) { }
                    if (vol < 1f) H.postDelayed(this, 1500);
                }
            }, 1500);
        } catch (Exception e) {
            try { mp = MediaPlayer.create(a, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)); if (mp != null) { mp.setLooping(true); mp.start(); } } catch (Exception ignored) { }
        }
        try {
            // Android 12+: VibratorManager; titreşim, ses kapalı olsa da alarm olarak çalışır
            if (Build.VERSION.SDK_INT >= 31) {
                android.os.VibratorManager vm = a.getSystemService(android.os.VibratorManager.class);
                vib = vm != null ? vm.getDefaultVibrator() : null;
            } else vib = a.getSystemService(Vibrator.class);
            long[] pat = {0, 900, 500, 900, 500, 1400, 800};
            int[] amp = {0, 255, 0, 255, 0, 255, 0};
            if (vibOn && vib != null && vib.hasVibrator()) {
                VibrationEffect ef = vib.hasAmplitudeControl() ? VibrationEffect.createWaveform(pat, amp, 0) : VibrationEffect.createWaveform(pat, 0);
                vib.vibrate(ef, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            }
        } catch (Exception ignored) { }
        // 10 dakika sonra kendiliğinden susar
        H.postDelayed(() -> { AlarmService.bitir(true); stop(); }, 10 * 60 * 1000L);
    }

    static synchronized void stop() { sustur(); AlarmService.bitir(false); }

    private static void sustur() {
        H.removeCallbacksAndMessages(null);
        if (mp != null) { try { mp.stop(); } catch (Exception ignored) { } try { mp.release(); } catch (Exception ignored) { } mp = null; }
        if (vib != null) { try { vib.cancel(); } catch (Exception ignored) { } vib = null; }
        if (wl != null) { try { if (wl.isHeld()) wl.release(); } catch (Exception ignored) { } wl = null; }
        if (prevVol >= 0 && app != null) {
            try { app.getSystemService(AudioManager.class).setStreamVolume(AudioManager.STREAM_ALARM, prevVol, 0); } catch (Exception ignored) { }
        }
        prevVol = -1;
        activeId = null;
    }
}
