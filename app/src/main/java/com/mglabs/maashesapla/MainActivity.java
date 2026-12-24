package com.mglabs.maashesapla;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.graphics.Rect;
import android.media.ExifInterface;
import android.provider.MediaStore;
import android.provider.Settings;

import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private WebView web;
    private String pendingSave;
    private static final int REQ_SAVE = 41;
    private static final int REQ_OPEN = 42;
    private static final int REQ_CAMERA = 43;
    private static final int REQ_PICK = 44;
    private static final int REQ_PERM = 45;
    private Uri cameraUri;
    private boolean pickOnly = false;
    private static final int REQ_SOUND = 46;
    private static final int REQ_KLASOR = 47;
    private static final java.util.concurrent.ExecutorService YEDEK = java.util.concurrent.Executors.newSingleThreadExecutor();

    private static final String BACK_JS = "(function(){try{return !!(window.__back&&window.__back());}catch(e){return false;}})()";
    private static final String FLUSH_JS = "(function(){try{window.__flush&&window.__flush();}catch(e){}})()";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;

        uiNight = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        if (savedInstanceState != null) {
            // Kamera ya da galeri açıkken Android uygulamayı bellekten atmış olabilir: kaldığı yerden sürer
            String cu = savedInstanceState.getString("cameraUri");
            cameraUri = cu == null ? null : Uri.parse(cu);
            pendingSave = savedInstanceState.getString("pendingSave");
            pickOnly = savedInstanceState.getBoolean("pickOnly", false);
        }
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        openPage(night);
        Vardiya.channels(this);
        openTabFrom(getIntent());
    }

    // Sayfayı kurar. Sayfa motoru (ayrı süreç) çökerse ya da bellekten atılırsa yeniden çağrılır.
    private void openPage(boolean night) {
        ready = false;
        web = new WebView(this);
        web.setBackgroundColor(night ? Color.parseColor("#0A1120") : Color.parseColor("#F2F4F9"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // Uygulama dışı bağlantılar tarayıcıda açılsın
                Uri u = request.getUrl();
                if ("file".equals(u.getScheme())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (view != web) return;
                ready = true;
                List<String> l = new ArrayList<>(waiting);
                waiting.clear();
                for (String c : l) view.evaluateJavascript(c, null);
                // kısa bir gecikmeyle iki kez bakılır (sayfa yenilenirken yanlış uyarı çıkmasın)
                view.postDelayed(() -> { if (view == web) view.evaluateJavascript("typeof window.A", v -> {
                    if (v != null && v.contains("undefined")) view.postDelayed(() -> { if (view == web) view.evaluateJavascript("typeof window.A", q -> { if (q != null && q.contains("undefined")) oldWebView(); }); }, 4000);
                }); }, 3000);
            }

            // Bu yakalanmazsa Android bütün uygulamayı kapatır
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                boolean busy = keepOn;
                setKeepOn(false);
                if (view == web) web = null;
                try { ((ViewGroup) view.getParent()).removeView(view); } catch (Exception ignored) { }
                view.destroy();
                if (isFinishing() || isDestroyed()) return true;
                waiting.clear();
                openPage((getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES);
                if (busy) toast("Okuma yarıda kaldı. Kayıtların duruyor, fotoğrafı yeniden seç.");
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    // Sayfa hiç çalışamadıysa boş ekran yerine nedeni ve çözümü gösterilir
    private void oldWebView() {
        if (isFinishing() || isDestroyed()) return;
        new android.app.AlertDialog.Builder(this).setTitle("Android System WebView eski")
                .setMessage("Uygulama bu telefondaki eski WebView sürümünde açılamadı. Play Store'dan “Android System WebView” ve “Chrome” uygulamalarını güncelle, sonra yeniden aç. Kayıtların silinmez.")
                .setPositiveButton("Güncelle", (d, w) -> {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.webview"))); }
                    catch (Exception e) { toast("Play Store açılamadı"); }
                }).setNegativeButton("Kapat", null).show();
    }

    private volatile boolean ready = false;            // sayfa yüklendi mi
    private final List<String> waiting = new ArrayList<>(); // sayfa yüklenene kadar bekleyen çağrılar
    private boolean keepOn = false;

    // Okuma sürerken ekran kapanmasın
    private void setKeepOn(boolean on) {
        keepOn = on;
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    private int uiNight = -1;
    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        int n = c.uiMode & Configuration.UI_MODE_NIGHT_MASK;
        if (n == uiNight) return;
        uiNight = n;
        js("window.__night&&window.__night(" + (n == Configuration.UI_MODE_NIGHT_YES) + ")");
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (cameraUri != null) out.putString("cameraUri", cameraUri.toString());
        out.putBoolean("pickOnly", pickOnly);
        if (pendingSave != null && pendingSave.length() < 200000) out.putString("pendingSave", pendingSave);
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_BACKGROUND || level == TRIM_MEMORY_RUNNING_CRITICAL) TessOcr.trim();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        openTabFrom(intent);
    }

    private void openTabFrom(Intent i) {
        if (i == null || !"shift".equals(i.getStringExtra("tab"))) return;
        i.removeExtra("tab");
        js("window.__openShift&&window.__openShift()");
    }

    @Override
    public void onBackPressed() {
        if (web == null || !ready) { finish(); return; }
        web.evaluateJavascript(BACK_JS, value -> {
            if (!"true".equals(value)) finish();
        });
    }

    @Override
    protected void onPause() {
        // Kapanmadan önce bekleyen kayıtları hemen yaz
        if (web != null) web.evaluateJavascript(FLUSH_JS, null);
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.removeJavascriptInterface("Android");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private void js(String code) {
        if (web == null || !ready) { if (!isDestroyed() && waiting.size() < 200) waiting.add(code); return; }
        web.evaluateJavascript(code, null);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        Uri uri = (resultCode == RESULT_OK && data != null) ? data.getData() : null;
        if (requestCode == REQ_SAVE) {
            String content = pendingSave;
            pendingSave = null;
            if (uri == null || content == null) { js("window.__onSaved&&window.__onSaved(false)"); return; }
            boolean ok = false;
            try (OutputStream os = getContentResolver().openOutputStream(uri, "wt")) {
                if (os != null) { os.write(content.getBytes(StandardCharsets.UTF_8)); ok = true; }
            } catch (Exception e) {
                try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                    if (os != null) { os.write(content.getBytes(StandardCharsets.UTF_8)); ok = true; }
                } catch (Exception ignored) { }
            }
            js("window.__onSaved&&window.__onSaved(" + ok + ")");
        } else if (requestCode == REQ_CAMERA || requestCode == REQ_PICK) {
            Uri src = requestCode == REQ_CAMERA ? (resultCode == RESULT_OK ? cameraUri : null) : uri;
            if (pickOnly) {
                pickOnly = false;
                if (src == null) { js("window.__onPicked&&window.__onPicked({ok:false,err:'cancel'})"); return; }
                final Uri fsrc = src;
                new Thread(() -> {
                    try {
                        Bitmap b = loadUpright(fsrc, 3200);
                        ByteArrayOutputStream bo = new ByteArrayOutputStream();
                        b.compress(Bitmap.CompressFormat.JPEG, 90, bo);
                        final String out = new JSONObject().put("ok", true).put("b64", Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP)).toString();
                        runOnUiThread(() -> js("window.__onPicked&&window.__onPicked(" + out + ")"));
                    } catch (Throwable e) {
                        final String m = JSONObject.quote("Fotoğraf açılamadı");
                        runOnUiThread(() -> js("window.__onPicked&&window.__onPicked({ok:false,err:" + m + "})"));
                    }
                }).start();
                return;
            }
            if (src == null) { js("window.__onOcr&&window.__onOcr({ok:false,err:'cancel'})"); return; }
            recognize(src);
        } else if (requestCode == REQ_KLASOR) {
            if (uri == null) return;
            YEDEK.execute(() -> {
                String t;
                try { t = Yedek.sec(getApplicationContext(), uri).toString(); }
                catch (Exception e) { t = "{\"ok\":false,\"err\":\"Bu klasöre yazma izni alınamadı. Başka bir klasör seç.\"}"; }
                final String o = t;
                runOnUiThread(() -> js("window.__onKlasor&&window.__onKlasor(" + o + ")"));
            });
        } else if (requestCode == REQ_SOUND) {
            if (resultCode != RESULT_OK || data == null) return;
            Uri u = data.getParcelableExtra(android.media.RingtoneManager.EXTRA_RINGTONE_PICKED_URI);
            String id = u == null ? "silent" : u.toString();
            String t = "Sessiz";
            if (u != null) {
                try { android.media.Ringtone r = android.media.RingtoneManager.getRingtone(this, u); t = r != null ? r.getTitle(this) : "Seçilen ses"; } catch (Exception e) { t = "Seçilen ses"; }
            }
            try {
                final String out = new JSONObject().put("id", id).put("t", t).toString();
                js("window.__onAlarmSound&&window.__onAlarmSound(" + out + ")");
            } catch (Exception ignored) { }
        } else if (requestCode == REQ_OPEN) {
            if (uri == null) return;
            try (InputStream is = getContentResolver().openInputStream(uri)) {
                if (is == null) throw new Exception("boş");
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n, total = 0;
                while ((n = is.read(buf)) > 0) {
                    total += n;
                    if (total > 30 * 1024 * 1024) throw new Exception("dosya çok büyük");
                    bo.write(buf, 0, n);
                }
                String text = new String(bo.toByteArray(), StandardCharsets.UTF_8);
                js("window.__onFile&&window.__onFile(" + JSONObject.quote(text) + ")");
            } catch (Exception e) {
                js("window.__onFile&&window.__onFile(null)");
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == REQ_PERM) {
            boolean ok = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
            js("window.__vardiyaPerm&&window.__vardiyaPerm(" + ok + ")");
            Vardiya.schedule(this);
        }
    }

    // ----- Çizelge fotoğrafını cihaz içinde oku (ML Kit) -----
    private Bitmap loadUpright(Uri uri, int maxSide) throws Exception {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        try (InputStream is = getContentResolver().openInputStream(uri)) { BitmapFactory.decodeStream(is, null, o); }
        int sample = 1;
        while (Math.max(o.outWidth, o.outHeight) / (sample * 2) >= maxSide) sample *= 2;
        BitmapFactory.Options o2 = new BitmapFactory.Options();
        o2.inSampleSize = sample;
        Bitmap b;
        try (InputStream is = getContentResolver().openInputStream(uri)) { b = BitmapFactory.decodeStream(is, null, o2); }
        if (b == null) throw new Exception("Fotoğraf açılamadı");
        int rot = 0;
        try (InputStream is = getContentResolver().openInputStream(uri)) {
            int or = new ExifInterface(is).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
            rot = or == ExifInterface.ORIENTATION_ROTATE_90 ? 90 : or == ExifInterface.ORIENTATION_ROTATE_180 ? 180 : or == ExifInterface.ORIENTATION_ROTATE_270 ? 270 : 0;
        } catch (Exception ignored) { }
        float sc = Math.min(1f, (float) maxSide / Math.max(b.getWidth(), b.getHeight()));
        if (rot != 0 || sc < 1f) {
            Matrix m = new Matrix();
            m.postScale(sc, sc);
            m.postRotate(rot);
            Bitmap r = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
            if (r != b) b.recycle();
            b = r;
        }
        return b;
    }

    private void recognize(Uri uri) {
        js("window.__onOcrStart&&window.__onOcrStart()");
        new Thread(() -> {
            try { recognizeBitmap(loadUpright(uri, 4000)); } catch (Throwable e) { ocrError(e); }
        }).start();
    }

    private void recognizeBitmap(final Bitmap bmp) {
        new Thread(() -> {
            try {
                JSONObject res;
                try {
                    res = SheetOcr.run(MainActivity.this, bmp, (f) -> runOnUiThread(() -> js("window.__vOcrProg&&window.__vOcrProg(" + f + ")")));
                } catch (Throwable t) {
                    // Tesseract çalışmazsa ML Kit ile okunur
                    JSONArray words = Ocr.words(bmp, true);
                    float ts = Math.min(1f, 3000f / Math.max(bmp.getWidth(), bmp.getHeight()));
                    Bitmap th = Bitmap.createScaledBitmap(bmp, Math.round(bmp.getWidth() * ts), Math.round(bmp.getHeight() * ts), true);
                    ByteArrayOutputStream bo = new ByteArrayOutputStream();
                    th.compress(Bitmap.CompressFormat.JPEG, 85, bo);
                    res = new JSONObject().put("ok", true).put("words", words).put("w", bmp.getWidth()).put("h", bmp.getHeight())
                            .put("img", "data:image/jpeg;base64," + Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP))
                            .put("tessErr", t.getClass().getSimpleName() + ": " + t.getMessage());
                }
                final String out = res.toString();
                runOnUiThread(() -> js("window.__onOcr&&window.__onOcr(" + out + ")"));
            } catch (Throwable e) { ocrError(e); }
        }).start();
    }

    private void ocrError(Throwable e) {
        final String msg = JSONObject.quote("Fotoğraf okunamadı: " + (e instanceof OutOfMemoryError ? "telefonun boş belleği yetmedi, açık uygulamaları kapatıp yeniden dene" : e.getMessage() == null ? "bilinmeyen hata" : e.getMessage()));
        runOnUiThread(() -> js("window.__onOcr&&window.__onOcr({ok:false,err:" + msg + "})"));
    }

    // ----- Bildirim ve alarmın gerçek durumu -----
    private static String otoMarka() {
        String m = (Build.MANUFACTURER + " " + Build.BRAND).toLowerCase(java.util.Locale.ROOT);
        String[][] l = {{"xiaomi", "Xiaomi"}, {"redmi", "Redmi"}, {"poco", "Poco"}, {"oppo", "Oppo"}, {"realme", "Realme"}, {"oneplus", "OnePlus"}, {"vivo", "Vivo"}, {"huawei", "Huawei"}, {"honor", "Honor"}, {"tecno", "Tecno"}, {"infinix", "Infinix"}};
        for (String[] x : l) if (m.contains(x[0])) return x[1];
        return "";
    }

    private String durum() {
        android.app.NotificationManager nm = getSystemService(android.app.NotificationManager.class);
        boolean n = nm.areNotificationsEnabled() && (Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED);
        String err = Vardiya.canExact(this) ? "" : "Alarmlar geç çalabilir. Dokun, “Alarmlar ve hatırlatıcılar” iznini aç.";
        if (err.isEmpty() && Build.VERSION.SDK_INT >= 34 && !nm.canUseFullScreenIntent()) err = "Alarm kilit ekranında tam ekran açılmaz. Dokun, “Tam ekran bildirimler” iznini aç.";
        try {
            return new JSONObject().put("auth", n ? "authorized" : "denied").put("alarmErr", err).put("notifs", Vardiya.kuruluN).put("alarms", Vardiya.kuruluA)
                    .put("pil", getSystemService(android.os.PowerManager.class).isIgnoringBatteryOptimizations(getPackageName())).put("oto", otoMarka()).toString();
        } catch (Exception e) { return "{}"; }
    }

    private boolean ac(Intent i) {
        try { startActivity(i); return true; } catch (Exception e) { return false; }
    }

    private void ayarAc(String k) {
        Uri u = Uri.parse("package:" + getPackageName());
        Intent uyg = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, u);
        if ("a".equals(k)) {
            if (!Vardiya.canExact(this) && Build.VERSION.SDK_INT >= 31 && ac(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, u))) return;
            if (Build.VERSION.SDK_INT >= 34 && ac(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, u))) return;
        } else if ("pil".equals(k)) {
            if (ac(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, u)) || ac(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))) return;
        } else if ("oto".equals(k)) {
            // üreticilerin otomatik başlatma ekranları; bulunamazsa uygulamanın ayar sayfası açılır
            String[][] l = {{"com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"},
                    {"com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"},
                    {"com.hihonor.systemmanager", "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity"},
                    {"com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"},
                    {"com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"}};
            for (String[] x : l) if (ac(new Intent().setClassName(x[0], x[1]))) return;
        } else if (Build.VERSION.SDK_INT >= 26 && ac(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()))) return;
        ac(uyg);
    }

    // ----- Güncelleme: indir, izin iste, Android'in kurulum ekranını aç -----
    private boolean indiriyor = false;
    private boolean izinBekliyor = false;

    private void guncelle() {
        if (indiriyor) return;
        indiriyor = true;
        setKeepOn(true);
        new Thread(() -> {
            String err = null;
            try {
                Guncelleme.indir(getApplicationContext(), (y) -> runOnUiThread(() -> js("window.__onUpdProg&&window.__onUpdProg(" + y + ")")));
            } catch (Exception e) { err = e.getMessage() == null || e instanceof java.io.IOException ? "bağlantı kurulamadı" : e.getMessage(); }
            final String fe = err;
            runOnUiThread(() -> {
                indiriyor = false;
                setKeepOn(false);
                if (isFinishing() || isDestroyed()) return;
                if (fe != null) { js("window.__onUpdErr&&window.__onUpdErr(" + JSONObject.quote(fe) + ")"); return; }
                js("window.__onUpdProg&&window.__onUpdProg(101)");
                kur();
            });
        }).start();
    }

    private void kur() {
        File f = Guncelleme.dosya(this);
        if (!f.exists()) return;
        if (!getPackageManager().canRequestPackageInstalls()) {
            izinBekliyor = true;
            toast("“Bu kaynağa izin ver”i aç, sonra geri dön");
            try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); return; }
            catch (Exception e) { izinBekliyor = false; }
        }
        try {
            Uri u = FileProvider.getUriForFile(this, getPackageName() + ".files", f);
            startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) { js("window.__onUpdErr&&window.__onUpdErr('kurulum ekranı açılamadı')"); }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (!izinBekliyor) return;
        izinBekliyor = false;
        if (getPackageManager().canRequestPackageInstalls()) kur();
        else js("window.__onUpdErr&&window.__onUpdErr('kurulum izni verilmedi')");
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }

    private static String hex(int c) {
        return String.format("#%06x", c & 0xFFFFFF);
    }

    private class Bridge {
        // Okuma raporu gibi metin dosyalarını paylaş
        @JavascriptInterface
        public void shareFile(final String name, final String text) {
            runOnUiThread(() -> {
                try {
                    File dir = new File(getCacheDir(), "pdf");
                    if (!dir.exists() && !dir.mkdirs()) throw new Exception("klasör oluşturulamadı");
                    File f = new File(dir, (name == null || name.isEmpty() ? "rapor.txt" : name).replaceAll("[^A-Za-z0-9_.-]", "_"));
                    try (FileOutputStream out = new FileOutputStream(f)) { out.write(text.getBytes("UTF-8")); }
                    Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".files", f);
                    Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(send, "Okuma raporunu paylaş"));
                } catch (Exception e) { toast("Paylaşılamadı: " + e.getMessage()); }
            });
        }

        @JavascriptInterface
        public void sharePdf(final String name, final String b64) {
            runOnUiThread(() -> {
                try {
                    File dir = new File(getCacheDir(), "pdf");
                    if (!dir.exists() && !dir.mkdirs()) throw new Exception("klasör oluşturulamadı");
                    String safe = (name == null || name.isEmpty() ? "Rapor" : name).replaceAll("[^A-Za-z0-9_.-]", "_");
                    File f = new File(dir, safe + ".pdf");
                    try (FileOutputStream out = new FileOutputStream(f)) {
                        out.write(Base64.decode(b64, Base64.DEFAULT));
                    }
                    Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".files", f);
                    Intent view = new Intent(Intent.ACTION_VIEW);
                    view.setDataAndType(uri, "application/pdf");
                    view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    try {
                        startActivity(view);
                    } catch (ActivityNotFoundException e) {
                        Intent send = new Intent(Intent.ACTION_SEND);
                        send.setType("application/pdf");
                        send.putExtra(Intent.EXTRA_STREAM, uri);
                        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(Intent.createChooser(send, "PDF'i paylaş"));
                    }
                } catch (Exception e) {
                    toast("PDF açılamadı: " + e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public void shareText(final String text) {
            runOnUiThread(() -> {
                try {
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("text/plain");
                    send.putExtra(Intent.EXTRA_TEXT, text);
                    startActivity(Intent.createChooser(send, "Paylaş"));
                } catch (Exception e) {
                    toast("Paylaşılamadı: " + e.getMessage());
                }
            });
        }

        // Yedek dosyasını kullanıcının seçtiği yere kaydet (izin gerektirmez)
        @JavascriptInterface
        public void saveFile(final String name, final String mime, final String content) {
            runOnUiThread(() -> {
                pendingSave = content;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(mime);
                i.putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(i, REQ_SAVE);
                } catch (Exception e) {
                    pendingSave = null;
                    toast("Dosya kaydedilemedi: " + e.getMessage());
                }
            });
        }

        // Yedek dosyasını paylaş (Drive, WhatsApp, e-posta…)
        @JavascriptInterface
        public void shareFile(final String name, final String mime, final String content) {
            runOnUiThread(() -> {
                try {
                    File dir = new File(getCacheDir(), "share");
                    if (!dir.exists() && !dir.mkdirs()) throw new Exception("klasör oluşturulamadı");
                    String safe = (name == null || name.isEmpty() ? "Yedek.json" : name).replaceAll("[^A-Za-z0-9_.-]", "_");
                    File f = new File(dir, safe);
                    try (FileOutputStream out = new FileOutputStream(f)) {
                        out.write(content.getBytes(StandardCharsets.UTF_8));
                    }
                    Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".files", f);
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType(mime);
                    send.putExtra(Intent.EXTRA_STREAM, uri);
                    send.putExtra(Intent.EXTRA_SUBJECT, safe);
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(send, "Yedeği paylaş"));
                } catch (Exception e) {
                    toast("Paylaşılamadı: " + e.getMessage());
                }
            });
        }

        // Yedek dosyasını seç ve oku
        @JavascriptInterface
        public void openFile() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/json", "text/plain", "application/octet-stream", "text/*"});
                try {
                    startActivityForResult(i, REQ_OPEN);
                } catch (Exception e) {
                    toast("Dosya seçici açılamadı: " + e.getMessage());
                }
            });
        }

        // Android 12+ : duvar kâğıdından gelen Material You renk paletleri
        @JavascriptInterface
        public String getPalette() {
            if (Build.VERSION.SDK_INT < 31) return "";
            try {
                String[] groups = {"accent1", "accent2", "accent3", "neutral1", "neutral2"};
                String[] keys = {"a1", "a2", "a3", "n1", "n2"};
                int[] shades = {0, 10, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000};
                StringBuilder sb = new StringBuilder("{");
                for (int g = 0; g < groups.length; g++) {
                    if (g > 0) sb.append(',');
                    sb.append('"').append(keys[g]).append("\":{");
                    for (int i = 0; i < shades.length; i++) {
                        int id = getResources().getIdentifier("system_" + groups[g] + "_" + shades[i], "color", "android");
                        if (id == 0) return "";
                        if (i > 0) sb.append(',');
                        sb.append('"').append(shades[i]).append("\":\"").append(hex(getColor(id))).append('"');
                    }
                    sb.append('}');
                }
                return sb.append('}').toString();
            } catch (Exception e) {
                return "";
            }
        }

        // Durum ve gezinme çubuğu renklerini uygulamanın temasına uydur
        @JavascriptInterface
        public void setBars(final String status, final String nav, final boolean lightBars) {
            runOnUiThread(() -> {
                try {
                    Window w = getWindow();
                    int sc = Color.parseColor(status);
                    w.setStatusBarColor(sc);
                    w.setNavigationBarColor(Color.parseColor(nav));
                    if (web != null) web.setBackgroundColor(sc);
                    View d = w.getDecorView();
                    int f = d.getSystemUiVisibility();
                    int flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    d.setSystemUiVisibility(lightBars ? (f | flags) : (f & ~flags));
                } catch (Exception ignored) { }
            });
        }

        // Kayıtların dosyadaki kopyası (önce geçici dosyaya yazılır, yarım dosya kalmaz)
        @JavascriptInterface
        public void kvSave(final String json) {
            synchronized (MainActivity.class) {
                File f = new File(getFilesDir(), "kayit.json"), t = new File(getFilesDir(), "kayit.json.tmp");
                try {
                    try (FileOutputStream out = new FileOutputStream(t)) { out.write(json.getBytes(StandardCharsets.UTF_8)); }
                    if (!t.renameTo(f)) t.delete();
                } catch (Exception e) { t.delete(); }
            }
        }

        @JavascriptInterface
        public String kvLoad() {
            synchronized (MainActivity.class) {
                File f = new File(getFilesDir(), "kayit.json");
                if (!f.exists()) return "";
                try (InputStream in = new java.io.FileInputStream(f)) {
                    ByteArrayOutputStream bo = new ByteArrayOutputStream();
                    byte[] b = new byte[1 << 16]; int n;
                    while ((n = in.read(b)) > 0) bo.write(b, 0, n);
                    return new String(bo.toByteArray(), StandardCharsets.UTF_8);
                } catch (Exception e) { return ""; }
            }
        }

        @JavascriptInterface
        public void keepOn(final boolean on) { runOnUiThread(() -> setKeepOn(on)); }

        @JavascriptInterface
        public void haptic() {
            runOnUiThread(() -> {
                if (web != null) web.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
            });
        }

        // ----- Uygulama içi güncelleme -----
        @JavascriptInterface
        public void updateCheck() {
            new Thread(() -> {
                final String o = Guncelleme.denetle();
                runOnUiThread(() -> js("window.__onUpdate&&window.__onUpdate(" + o + ")"));
            }).start();
        }

        @JavascriptInterface
        public void updateInstall() { runOnUiThread(MainActivity.this::guncelle); }

        // ----- Vardiyalarım -----
        @JavascriptInterface
        public String caps() {
            return "{\"ocr\":true,\"notif\":true,\"alarm\":\"android\",\"widget\":true,\"ics\":true,\"cells\":true,\"crop\":true,\"gallery\":true,\"tess\":true,\"update\":true,\"cam\":true,\"klasor\":true}";
        }

        // Temizlenmiş görüntüyü Tesseract ile oku (aynı anda en çok 3 iş)
        @JavascriptInterface
        public void ocrTess(final String id, final String b64, final String mode) {
            final String qid = JSONObject.quote(id);
            TessOcr.pool().execute(() -> {
                String out;
                try {
                    byte[] raw = Base64.decode(b64, Base64.DEFAULT);
                    Bitmap bmp = BitmapFactory.decodeByteArray(raw, 0, raw.length);
                    if (bmp == null) throw new Exception("görüntü açılamadı");
                    JSONArray w;
                    if (mode != null && mode.startsWith("grid")) {
                        String[] g = mode.split(":");
                        w = TessOcr.grid(MainActivity.this, bmp, Integer.parseInt(g[1]), Integer.parseInt(g[2]), Integer.parseInt(g[3]), Integer.parseInt(g[4]), "gridn".equals(g[0]));
                    } else w = TessOcr.words(MainActivity.this, bmp, mode == null ? "page" : mode);
                    bmp.recycle();
                    out = new JSONObject().put("ok", true).put("words", w).toString();
                } catch (Throwable e) {
                    out = "{\"ok\":false}";
                }
                final String o = out;
                runOnUiThread(() -> js("window.__onOcrImg&&window.__onOcrImg(" + qid + "," + o + ")"));
            });
        }

        @JavascriptInterface
        public void pickImage(final String src) {
            scanSheet(src);
            pickOnly = true;
        }

        @JavascriptInterface
        public void scanImage(final String b64) {
            runOnUiThread(() -> js("window.__onOcrStart&&window.__onOcrStart()"));
            try {
                byte[] raw = Base64.decode(b64, Base64.DEFAULT);
                Bitmap bmp = BitmapFactory.decodeByteArray(raw, 0, raw.length);
                if (bmp == null) throw new Exception("görüntü açılamadı");
                recognizeBitmap(bmp);
            } catch (Throwable e) { ocrError(e); }
        }

        // Telefonun alarm seslerinden birini seç
        @JavascriptInterface
        public void pickAlarmSound(final String current) {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(android.media.RingtoneManager.ACTION_RINGTONE_PICKER);
                    i.putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_TYPE, android.media.RingtoneManager.TYPE_ALARM);
                    i.putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_TITLE, "Alarm sesi");
                    i.putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false);
                    i.putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true);
                    i.putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_DEFAULT_URI, android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_ALARM));
                    Uri cur = null;
                    if (current != null && current.startsWith("content:")) cur = Uri.parse(current);
                    else cur = android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_ALARM);
                    i.putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, cur);
                    startActivityForResult(i, REQ_SOUND);
                } catch (Exception e) { toast("Ses seçici açılamadı"); }
            });
        }

        // Resmi galeriye (Resimler/MG Security PRO) kaydet
        @JavascriptInterface
        public void saveImage(final String name, final String b64) {
            new Thread(() -> {
                boolean ok = false; String err = "";
                try {
                    byte[] raw = Base64.decode(b64, Base64.DEFAULT);
                    android.content.ContentValues v = new android.content.ContentValues();
                    v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
                    v.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                    if (Build.VERSION.SDK_INT >= 29) {
                        v.put(MediaStore.Images.Media.RELATIVE_PATH, android.os.Environment.DIRECTORY_PICTURES + "/MG Security PRO");
                        v.put(MediaStore.Images.Media.IS_PENDING, 1);
                    } else if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                        runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, 47));
                        throw new Exception("Depolama izni ver, sonra tekrar dene.");
                    }
                    Uri u = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                    if (u == null) throw new Exception("Galeri kaydı oluşturulamadı");
                    try (OutputStream os = getContentResolver().openOutputStream(u)) { if (os == null) throw new Exception("yazılamadı"); os.write(raw); }
                    if (Build.VERSION.SDK_INT >= 29) { v.clear(); v.put(MediaStore.Images.Media.IS_PENDING, 0); getContentResolver().update(u, v, null, null); }
                    ok = true;
                } catch (Exception e) { err = e.getMessage() == null ? "" : e.getMessage(); }
                final String out = "window.__onImgSaved&&window.__onImgSaved(" + ok + "," + JSONObject.quote(err) + ")";
                runOnUiThread(() -> js(out));
            }).start();
        }

        @JavascriptInterface
        public void scanSheet(final String src) {
            pickOnly = false;
            runOnUiThread(() -> {
                try {
                    if ("camera".equals(src)) {
                        File dir = new File(getCacheDir(), "kamera");
                        if (!dir.exists() && !dir.mkdirs()) throw new Exception("klasör oluşturulamadı");
                        File f = new File(dir, "cizelge.jpg");
                        cameraUri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".files", f);
                        Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        i.putExtra(MediaStore.EXTRA_OUTPUT, cameraUri);
                        i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivityForResult(i, REQ_CAMERA);
                    } else {
                        Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                        i.setType("image/*");
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        startActivityForResult(Intent.createChooser(i, "Çizelge fotoğrafı"), REQ_PICK);
                    }
                } catch (Exception e) {
                    toast("Açılamadı: " + e.getMessage());
                }
            });
        }

        // Hücre kesitlerinden oluşan görüntüyü oku (ikinci okuma)
        @JavascriptInterface
        public void ocrImage(final String id, final String b64) {
            final String qid = JSONObject.quote(id);
            try {
                byte[] raw = Base64.decode(b64, Base64.DEFAULT);
                Bitmap bmp = BitmapFactory.decodeByteArray(raw, 0, raw.length);
                if (bmp == null) throw new Exception("görüntü açılamadı");
                new Thread(() -> {
                    try {
                        JSONArray words = Ocr.words(bmp, false);
                        final String out = new JSONObject().put("ok", true).put("words", words).toString();
                        runOnUiThread(() -> js("window.__onOcrImg&&window.__onOcrImg(" + qid + "," + out + ")"));
                    } catch (Exception e) {
                        runOnUiThread(() -> js("window.__onOcrImg&&window.__onOcrImg(" + qid + ",{ok:false})"));
                    }
                }).start();
            } catch (Exception e) {
                runOnUiThread(() -> js("window.__onOcrImg&&window.__onOcrImg(" + qid + ",{ok:false})"));
            }
        }

        @JavascriptInterface
        public void vardiyaSync(final String json) {
            Vardiya.sync(getApplicationContext(), json, () -> {
                final String out = durum();
                runOnUiThread(() -> js("window.__vardiyaSynced&&window.__vardiyaSynced(" + out + ")"));
            });
        }

        // Eksik iznin ayar ekranı: n bildirim, a alarm, pil pil kısıtlaması, oto otomatik başlatma
        @JavascriptInterface
        public void ayarAc(final String k) { runOnUiThread(() -> MainActivity.this.ayarAc(k)); }

        // ----- Klasöre otomatik yedek -----
        @JavascriptInterface
        public void klasorSec() {
            runOnUiThread(() -> {
                try {
                    // Belgeler klasöründe açılır (İndirilenler'e ve ana dizine Android izin vermez)
                    Uri ilk = android.provider.DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:Documents");
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).putExtra(android.provider.DocumentsContract.EXTRA_INITIAL_URI, ilk).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION), REQ_KLASOR);
                } catch (Exception e) { js("window.__onKlasor&&window.__onKlasor({ok:false,err:'Bu telefonda klasör seçme ekranı yok.'})"); }
            });
        }

        @JavascriptInterface
        public void klasorYaz(final String json) {
            YEDEK.execute(() -> {
                boolean ok = false;
                try { Yedek.kaydet(getApplicationContext(), json); ok = true; } catch (Exception ignored) { }
                final boolean o = ok;
                runOnUiThread(() -> js("window.__onKlasorYazildi&&window.__onKlasorYazildi({ok:" + o + "})"));
            });
        }

        @JavascriptInterface
        public void klasorOku() {
            YEDEK.execute(() -> {
                String t = "null";
                try { t = JSONObject.quote(Yedek.getir(getApplicationContext())); } catch (Exception ignored) { }
                final String o = t;
                runOnUiThread(() -> js("window.__onCloudData&&window.__onCloudData(" + o + ")"));
            });
        }

        @JavascriptInterface
        public void klasorKapat() { YEDEK.execute(() -> Yedek.kapat(getApplicationContext())); }

        // ----- Çizelge fotoğrafı: dosyalar/cizelgeler/YYYY-MM.jpg -----
        private File photoFile(String ym) {
            String safe = ym == null ? "" : ym.replaceAll("[^0-9-]", "");
            File dir = new File(getFilesDir(), "cizelgeler");
            if (!dir.exists()) dir.mkdirs();
            return new File(dir, (safe.isEmpty() ? "x" : safe) + ".jpg");
        }

        @JavascriptInterface
        public void saveSheetImg(final String ym, final String b64) {
            File f = photoFile(ym), t = new File(f.getPath() + ".tmp");
            try {
                try (FileOutputStream out = new FileOutputStream(t)) { out.write(Base64.decode(b64, Base64.DEFAULT)); }
                if (!t.renameTo(f)) t.delete();
            } catch (Throwable e) { t.delete(); }
        }

        @JavascriptInterface
        public void loadSheetImg(final String id, final String ym) {
            String url = "";
            try {
                File f = photoFile(ym);
                if (f.exists()) {
                    byte[] b = new byte[(int) f.length()];
                    try (java.io.FileInputStream in = new java.io.FileInputStream(f)) { int o = 0, r; while (o < b.length && (r = in.read(b, o, b.length - o)) > 0) o += r; }
                    url = "data:image/jpeg;base64," + Base64.encodeToString(b, Base64.NO_WRAP);
                }
            } catch (Exception ignored) { }
            final String js = "window.__onSheetImg&&window.__onSheetImg(" + JSONObject.quote(id) + "," + JSONObject.quote(url) + ")";
            runOnUiThread(() -> js(js));
        }

        @JavascriptInterface
        public void delSheetImg(final String ym) {
            try { photoFile(ym).delete(); } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void notifPerm() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_PERM);
                else js("window.__vardiyaPerm&&window.__vardiyaPerm(true)");
            });
        }

        @JavascriptInterface
        public void alarmPerm() {
            runOnUiThread(() -> {
                if (!Vardiya.canExact(MainActivity.this) && Build.VERSION.SDK_INT >= 31) {
                    try { startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getPackageName()))); } catch (Exception ignored) { }
                } else if (Build.VERSION.SDK_INT >= 34 && !getSystemService(android.app.NotificationManager.class).canUseFullScreenIntent()) {
                    try { startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getPackageName()))); } catch (Exception ignored) { }
                }
                notifPerm();
            });
        }

        @JavascriptInterface
        public void openCalendar(final String name, final String text) {
            runOnUiThread(() -> {
                try {
                    File dir = new File(getCacheDir(), "share");
                    if (!dir.exists() && !dir.mkdirs()) throw new Exception("klasör oluşturulamadı");
                    String safe = (name == null || name.isEmpty() ? "Vardiyalar.ics" : name).replaceAll("[^A-Za-z0-9_.-]", "_");
                    File f = new File(dir, safe);
                    try (FileOutputStream out = new FileOutputStream(f)) { out.write(text.getBytes(StandardCharsets.UTF_8)); }
                    Uri u = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".files", f);
                    Intent view = new Intent(Intent.ACTION_VIEW).setDataAndType(u, "text/calendar").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    try {
                        startActivity(view);
                    } catch (ActivityNotFoundException e) {
                        Intent send = new Intent(Intent.ACTION_SEND).setType("text/calendar").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(Intent.createChooser(send, "Takvime ekle"));
                    }
                } catch (Exception e) {
                    toast("Takvim dosyası açılamadı: " + e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public void shareImage(final String name, final String b64) {
            runOnUiThread(() -> {
                try {
                    File dir = new File(getCacheDir(), "share");
                    if (!dir.exists() && !dir.mkdirs()) throw new Exception("klasör oluşturulamadı");
                    File f = new File(dir, (name == null || name.isEmpty() ? "Vardiyalar.png" : name).replaceAll("[^A-Za-z0-9_.-]", "_"));
                    try (FileOutputStream out = new FileOutputStream(f)) { out.write(Base64.decode(b64, Base64.DEFAULT)); }
                    Uri u = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".files", f);
                    Intent send = new Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(send, "Vardiyalarımı paylaş"));
                } catch (Exception e) {
                    toast("Paylaşılamadı: " + e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public String version() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "";
            }
        }
    }
}
