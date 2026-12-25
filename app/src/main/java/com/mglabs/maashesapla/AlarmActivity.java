package com.mglabs.maashesapla;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Tam ekran vardiya alarmı: kilit ekranında da açılır. Ertele düğmesi, kapatmak için kaydır. */
public class AlarmActivity extends Activity {
    private static java.lang.ref.WeakReference<AlarmActivity> cur;
    static void closeAll() {
        AlarmActivity a = cur == null ? null : cur.get();
        if (a != null) a.runOnUiThread(() -> { a.done = true; a.finishAndRemoveTask(); });
    }
    private final Handler h = new Handler(Looper.getMainLooper());
    private TextView clock, dateV;
    private Intent src;
    private boolean done = false;

    private int dp(float v) { return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics())); }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        cur = new java.lang.ref.WeakReference<>(this);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.parseColor("#0B1220"));
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        start(getIntent());
    }

    @Override
    protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); start(i); }

    private void start(Intent in) {
        String id = in.getStringExtra("id");
        if (id != null && Vardiya.isDone(this, id)) { finishAndRemoveTask(); return; }
        if (id != null && id.equals(AlarmRinger.activeId) && src != null) return; // aynı alarm ikinci kez açıldı
        src = in;
        done = false;
        // yedek bildirim (ses kanaldan çalıyorsa) kapatılır; ses buradan çalar
        int nid = (id == null ? "x" : id).hashCode();
        try { getSystemService(NotificationManager.class).cancel(nid); } catch (Exception ignored) { }
        if (id == null || !id.equals(AlarmRinger.activeId)) {
            try { AlarmService.baslat(this, in); }
            catch (Exception e) { AlarmRinger.start(this, id, in.getStringExtra("sound"), in.getIntExtra("vol", 100), in.getBooleanExtra("ramp", false), in.getBooleanExtra("vib", true)); }
        }
        build(in);
    }

    private TextView tv(String s, float sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        return t;
    }

    @SuppressLint("ClickableViewAccessibility")
    private void build(Intent in) {
        String title = in.getStringExtra("title"), body = in.getStringExtra("body"), code = in.getStringExtra("code");
        String col = in.getStringExtra("color");
        int accent = Color.parseColor("#E8A33D");
        accent = Vardiya.renk(col, accent);
        int snooze = in.getIntExtra("snooze", 0);

        FrameLayout root = new FrameLayout(this);
        GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[]{Color.parseColor("#0B1220"), Color.parseColor("#14233D"), Color.parseColor("#1E3556")});
        root.setBackground(bg);

        LinearLayout col1 = new LinearLayout(this);
        col1.setOrientation(LinearLayout.VERTICAL);
        col1.setGravity(Gravity.CENTER_HORIZONTAL);
        col1.setPadding(dp(24), dp(56), dp(24), dp(24));

        String ust = in.getStringExtra("cap");
        boolean talep = ust != null && !ust.isEmpty(); // personel talebi: bütün ayrıntı görünsün
        TextView cap = tv(talep ? ust : "VARDİYA ALARMI", 13, Color.parseColor("#9FB3D1"), true);
        cap.setLetterSpacing(0.18f);
        col1.addView(cap);
        clock = tv("", 76, Color.WHITE, false);
        clock.setTypeface(Typeface.create("sans-serif-light", Typeface.NORMAL));
        clock.setPadding(0, dp(8), 0, 0);
        col1.addView(clock);
        dateV = tv("", 17, Color.parseColor("#C9D6EA"), false);
        col1.addView(dateV);

        // kod rozeti
        if (code != null && !code.isEmpty()) {
            TextView chip = tv(code, 30, Color.parseColor("#1B1B1B"), true);
            GradientDrawable cb = new GradientDrawable();
            cb.setShape(GradientDrawable.OVAL);
            cb.setColor(accent);
            chip.setBackground(cb);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(68), dp(68));
            lp.topMargin = dp(22);
            col1.addView(chip, lp);
        }
        TextView t = tv(title == null ? "Vardiya" : title, 26, Color.WHITE, true);
        t.setPadding(0, dp(18), 0, dp(6));
        col1.addView(t);
        if (body != null && !body.isEmpty()) {
            TextView bd = tv(body, 16, Color.parseColor("#C9D6EA"), false);
            bd.setMaxLines(talep ? 12 : 3); bd.setEllipsize(TextUtils.TruncateAt.END);
            col1.addView(bd);
        }
        String team = in.getStringExtra("team");
        if (team != null && !team.trim().isEmpty()) {
            LinearLayout box = new LinearLayout(this);
            box.setOrientation(LinearLayout.VERTICAL);
            box.setPadding(dp(18), dp(14), dp(18), dp(16));
            GradientDrawable bb = new GradientDrawable();
            bb.setCornerRadius(dp(20));
            bb.setColor(Color.parseColor("#1FFFFFFF"));
            box.setBackground(bb);
            TextView tl = tv(Vardiya.ekipBaslik(in).toUpperCase(Locale.forLanguageTag("tr-TR")), 12, Color.parseColor("#9FB3D1"), true);
            tl.setLetterSpacing(0.14f);
            box.addView(tl);
            String[] names = team.split(",\\s*");
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < names.length; i++) { if (i > 0) sb.append("  ·  "); sb.append(names[i].trim()); }
            TextView tn = tv(sb.toString(), 15, Color.WHITE, false);
            tn.setPadding(0, dp(8), 0, 0);
            tn.setLineSpacing(dp(3), 1f);
            tn.setMaxLines(5); tn.setEllipsize(TextUtils.TruncateAt.END);
            box.addView(tn);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.topMargin = dp(22);
            col1.addView(box, lp);
        }
        // küçük ekranda üst bölüm kaydırılır, düğmeler her zaman görünür
        LinearLayout sayfa = new LinearLayout(this);
        sayfa.setOrientation(LinearLayout.VERTICAL);
        android.widget.ScrollView sv = new android.widget.ScrollView(this);
        sv.setVerticalScrollBarEnabled(false);
        sv.addView(col1);
        sayfa.addView(sv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        LinearLayout bottom = new LinearLayout(this);
        bottom.setOrientation(LinearLayout.VERTICAL);
        bottom.setPadding(dp(24), 0, dp(24), dp(48));
        if (snooze > 0) {
            TextView sz = tv("Ertele · " + snooze + " dk", 18, Color.WHITE, true);
            GradientDrawable sb = new GradientDrawable();
            sb.setCornerRadius(dp(30));
            sb.setColor(Color.parseColor("#33FFFFFF"));
            sz.setBackground(sb);
            sz.setOnClickListener(v -> { v.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS); snooze(); });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(60));
            lp.bottomMargin = dp(18);
            bottom.addView(sz, lp);
        }
        // kaydırarak kapat
        final FrameLayout track = new FrameLayout(this);
        GradientDrawable tb = new GradientDrawable();
        tb.setCornerRadius(dp(36));
        tb.setColor(Color.parseColor("#22FFFFFF"));
        tb.setStroke(dp(1), Color.parseColor("#33FFFFFF"));
        track.setBackground(tb);
        final TextView hint = tv("Kapatmak için kaydır  ›››", 16, Color.parseColor("#D7E2F2"), true);
        track.addView(hint, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        final TextView thumb = tv("✕", 24, Color.parseColor("#0B1220"), true);
        GradientDrawable th = new GradientDrawable();
        th.setShape(GradientDrawable.OVAL);
        th.setColor(Color.WHITE);
        thumb.setBackground(th);
        FrameLayout.LayoutParams tlp = new FrameLayout.LayoutParams(dp(64), dp(64), Gravity.START | Gravity.CENTER_VERTICAL);
        tlp.leftMargin = dp(4);
        track.addView(thumb, tlp);
        final float[] down = {0};
        thumb.setOnTouchListener((v, e) -> {
            float max = track.getWidth() - thumb.getWidth() - dp(8);
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN: down[0] = e.getRawX() - thumb.getTranslationX(); return true;
                case MotionEvent.ACTION_MOVE:
                    float x = Math.max(0, Math.min(max, e.getRawX() - down[0]));
                    thumb.setTranslationX(x);
                    hint.setAlpha(1f - x / Math.max(1, max));
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    if (thumb.getTranslationX() > max * 0.82f) { v.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS); dismissAlarm(); }
                    else { thumb.animate().translationX(0).setDuration(220).start(); hint.animate().alpha(1).setDuration(220).start(); }
                    return true;
            }
            return false;
        });
        bottom.addView(track, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(72)));
        sayfa.addView(bottom, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        root.addView(sayfa, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        tick();
    }

    private void tick() {
        if (clock == null) return;
        Date d = new Date();
        clock.setText(new SimpleDateFormat("HH:mm", Locale.forLanguageTag("tr-TR")).format(d));
        dateV.setText(new SimpleDateFormat("d MMMM EEEE", Locale.forLanguageTag("tr-TR")).format(d));
        h.removeCallbacksAndMessages(null);
        h.postDelayed(this::tick, 1000);
    }

    private void snooze() {
        if (done) return; done = true;
        AlarmRinger.stop();
        Vardiya.snooze(this, src);
        finishAndRemoveTask();
    }

    private void dismissAlarm() {
        if (done) return; done = true;
        AlarmRinger.stop();
        String id = src.getStringExtra("id");
        Vardiya.markDone(this, id);
        try { getSystemService(NotificationManager.class).cancel((id == null ? "x" : id).hashCode()); } catch (Exception ignored) { }
        try { getSystemService(NotificationManager.class).cancel(Vardiya.ONGOING_ID); } catch (Exception ignored) { }
        finishAndRemoveTask();
    }

    @Override
    public void onBackPressed() { /* geri tuşu alarmı kapatmaz; kaydır ya da ertele */ }

    @Override
    protected void onDestroy() { h.removeCallbacksAndMessages(null); super.onDestroy(); }
}
