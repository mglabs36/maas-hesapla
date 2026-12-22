package com.mglabs.maashesapla;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

// Ana ekran widget'ı: şu anki / sıradaki vardiya, geri sayım ve önümüzdeki 7 gün
public class VardiyaWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager wm, int[] ids) { update(c, wm, ids); }

    static void update(Context c, AppWidgetManager wm, int[] ids) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.vardiya_widget);
        Intent open = new Intent(c, MainActivity.class).putExtra("tab", "shift").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(c, 7, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        String title = "Çizelge yok", sub = "Uygulamada Vardiya sekmesinden ekle", week = "";
        long target = 0;
        try {
            JSONArray days = new JSONObject(Vardiya.prefs(c).getString("plan", "{}")).optJSONArray("days");
            long now = System.currentTimeMillis();
            SimpleDateFormat hm = new SimpleDateFormat("HH:mm", Locale.forLanguageTag("tr-TR"));
            SimpleDateFormat ymd = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            String today = ymd.format(new Date(now));
            Calendar cal = Calendar.getInstance(); cal.add(Calendar.DAY_OF_MONTH, 1);
            String tomorrow = ymd.format(cal.getTime());
            if (days != null && days.length() > 0) {
                JSONObject cur = null, next = null;
                for (int k = 0; k < days.length(); k++) {
                    JSONObject d = days.getJSONObject(k);
                    long s = d.optLong("start", 0), e = d.optLong("end", 0);
                    if (s > 0 && s <= now && e > now) cur = d;
                    if (s > now && next == null) next = d;
                }
                if (cur != null) {
                    title = cur.optString("t") + " vardiyasındasın";
                    sub = hm.format(new Date(cur.optLong("end"))) + "'de bitiyor";
                    target = cur.optLong("end");
                } else if (next != null) {
                    String ds = next.optString("date");
                    String w = ds.equals(today) ? "Bugün" : ds.equals(tomorrow) ? "Yarın" : ds.substring(8) + "." + ds.substring(5, 7);
                    title = w + " " + next.optString("t").toLowerCase(Locale.forLanguageTag("tr-TR"));
                    sub = hm.format(new Date(next.optLong("start"))) + "–" + hm.format(new Date(next.optLong("end")));
                    target = next.optLong("start");
                } else { title = "Yaklaşan vardiya yok"; sub = ""; }
                StringBuilder sb = new StringBuilder();
                String[] gn = {"Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"};
                int shown = 0;
                for (int k = 0; k < days.length() && shown < 7; k++) {
                    JSONObject d = days.getJSONObject(k);
                    if (d.optString("date").compareTo(today) < 0) continue;
                    Date dt = ymd.parse(d.optString("date"));
                    Calendar cc = Calendar.getInstance(); cc.setTime(dt);
                    String code = d.optString("code");
                    if (sb.length() > 0) sb.append("   ");
                    sb.append(gn[cc.get(Calendar.DAY_OF_WEEK) - 1]).append(' ').append(code.isEmpty() ? "–" : code);
                    shown++;
                }
                week = sb.toString();
            }
            v.setTextViewText(R.id.w_title, title);
            v.setTextViewText(R.id.w_sub, sub);
            v.setTextViewText(R.id.w_week, week);
            if (target > now) {
                v.setViewVisibility(R.id.w_timer, View.VISIBLE);
                v.setChronometer(R.id.w_timer, SystemClock.elapsedRealtime() + (target - now), null, true);
                if (android.os.Build.VERSION.SDK_INT >= 24) v.setChronometerCountDown(R.id.w_timer, true);
            } else v.setViewVisibility(R.id.w_timer, View.GONE);
        } catch (Exception e) {
            v.setTextViewText(R.id.w_title, title);
            v.setTextViewText(R.id.w_sub, sub);
        }
        for (int id : ids) wm.updateAppWidget(id, v);
    }
}
