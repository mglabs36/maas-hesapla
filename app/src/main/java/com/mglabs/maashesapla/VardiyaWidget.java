package com.mglabs.maashesapla;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;
import android.util.TypedValue;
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
        for (int id : ids) wm.updateAppWidget(id, gorunum(c, wm.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 200) < 128));
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager wm, int id, android.os.Bundle o) { update(c, wm, new int[]{id}); }

    private static int[] stil(String renk) {
        switch (renk == null ? "" : renk) {
            case "day": return new int[]{R.drawable.w_day, R.color.w_day_y};
            case "night": return new int[]{R.drawable.w_night, R.color.w_night_y};
            case "mid": return new int[]{R.drawable.w_mid, R.color.w_mid_y};
            case "leave": return new int[]{R.drawable.w_leave, R.color.w_leave_y};
            case "sick": return new int[]{R.drawable.w_sick, R.color.w_sick_y};
            case "unpaid": return new int[]{R.drawable.w_unpaid, R.color.w_unpaid_y};
            case "h24": return new int[]{R.drawable.w_h24, R.color.w_h24_y};
            default: return new int[]{R.drawable.w_off, R.color.w_off_y};
        }
    }

    /** kisa: alçak widget; ayın günleri yazılmaz */
    static RemoteViews gorunum(Context c, boolean kisa) {
        Locale tr = Locale.forLanguageTag("tr-TR");
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.vardiya_widget);
        Intent open = new Intent(c, MainActivity.class).putExtra("tab", "shift").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(c, 7, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        v.removeAllViews(R.id.w_week);
        String title = "Çizelge yok", sub = "Vardiya sekmesinden çizelgeni ekle";
        long now = System.currentTimeMillis(), target = 0;
        try {
            JSONArray days = new JSONObject(Vardiya.prefs(c).getString("plan", "{}")).optJSONArray("days");
            SimpleDateFormat hm = new SimpleDateFormat("HH:mm", tr), ymd = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            String today = ymd.format(new Date(now));
            Calendar cal = Calendar.getInstance();
            cal.add(Calendar.DAY_OF_MONTH, 1);
            String tomorrow = ymd.format(cal.getTime());
            JSONObject cur = null, next = null;
            boolean dolu = false;
            for (int k = 0; days != null && k < days.length(); k++) {
                JSONObject d = days.getJSONObject(k);
                if (!d.optString("code").isEmpty()) dolu = true;
                long s = d.optLong("start", 0), e = d.optLong("end", 0);
                if (s > 0 && s <= now && e > now) cur = d;
                if (s > now && next == null) next = d;
            }
            if (cur != null) {
                target = cur.optLong("end");
                title = cur.optString("t") + " vardiyası";
                sub = "Bitiş " + hm.format(new Date(target)) + ", kalan";
            } else if (next != null) {
                target = next.optLong("start");
                String ds = next.optString("date");
                String w = ds.equals(today) ? "Bugün" : ds.equals(tomorrow) ? "Yarın" : new SimpleDateFormat("d MMMM", tr).format(new Date(target));
                title = w + " " + next.optString("t").toLowerCase(tr);
                sub = hm.format(new Date(target)) + "–" + hm.format(new Date(next.optLong("end"))) + ", başlamasına";
            } else if (dolu) { title = "Yaklaşan vardiya yok"; sub = "Yeni ayın çizelgesini ekleyebilirsin"; }
            String[] gn = {"Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"};
            for (int k = 0, n = 0; dolu && k < days.length() && n < 7; k++) {
                JSONObject d = days.getJSONObject(k);
                if (d.optString("date").compareTo(today) < 0) continue;
                Calendar cc = Calendar.getInstance();
                cc.setTime(ymd.parse(d.optString("date")));
                String code = d.optString("code");
                int[] st = stil(code.isEmpty() ? "" : d.optString("c"));
                RemoteViews g = new RemoteViews(c.getPackageName(), R.layout.vardiya_widget_gun);
                g.setTextViewText(R.id.g_ad, gn[cc.get(Calendar.DAY_OF_WEEK) - 1]);
                g.setTextViewText(R.id.g_kod, code.isEmpty() ? "–" : code);
                g.setTextViewTextSize(R.id.g_kod, TypedValue.COMPLEX_UNIT_SP, code.length() > 2 ? 10 : 13);
                g.setInt(R.id.g_kod, "setBackgroundResource", st[0]);
                g.setTextColor(R.id.g_kod, c.getColor(st[1]));
                g.setTextViewText(R.id.g_no, String.valueOf(cc.get(Calendar.DAY_OF_MONTH)));
                g.setViewVisibility(R.id.g_no, kisa ? View.GONE : View.VISIBLE);
                v.addView(R.id.w_week, g);
                n++;
            }
        } catch (Exception ignored) { }
        v.setTextViewText(R.id.w_title, title);
        v.setTextViewText(R.id.w_sub, sub);
        v.setViewVisibility(R.id.w_timer, target > now ? View.VISIBLE : View.GONE);
        if (target > now) {
            v.setChronometer(R.id.w_timer, SystemClock.elapsedRealtime() + (target - now), null, true);
            v.setChronometerCountDown(R.id.w_timer, true);
        }
        Calendar g = Calendar.getInstance();
        g.add(Calendar.DAY_OF_MONTH, 1); g.set(Calendar.HOUR_OF_DAY, 0); g.set(Calendar.MINUTE, 0); g.set(Calendar.SECOND, 5);
        Vardiya.widgetAt(c, target > now ? Math.min(target + 1000, g.getTimeInMillis()) : g.getTimeInMillis());
        return v;
    }
}
