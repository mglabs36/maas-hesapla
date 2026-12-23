package com.mglabs.maashesapla;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.os.Build;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Uygulama içi güncelleme: son Android sürümünün numarasına bakar, APK'yı indirir; kurulumu Android yapar. */
final class Guncelleme {
    // Adres sabit: sayfadan gelen hiçbir bilgi indirme adresini değiştiremez
    private static final String KOK = "https://github.com/mglabs36/maas-hesapla/releases/latest/download/";

    interface Ilerleme { void yuzde(int y); }

    private Guncelleme() { }

    private static HttpURLConnection ac(String url) throws Exception {
        // GitHub dosyayı başka bir sunucuya yönlendirir; yalnız https izlenir
        for (int k = 0; k < 6; k++) {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setUseCaches(false);
            c.setInstanceFollowRedirects(false);
            int s = c.getResponseCode();
            if (s == 200) return c;
            String l = c.getHeaderField("Location");
            c.disconnect();
            if (s < 300 || s > 399 || l == null) throw new Exception("sunucu yanıtı " + s);
            URL n = new URL(new URL(url), l);
            if (!"https".equals(n.getProtocol())) throw new Exception("güvensiz adres");
            url = n.toString();
        }
        throw new Exception("çok fazla yönlendirme");
    }

    static String denetle() {
        try {
            HttpURLConnection c = ac(KOK + "surum.json");
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] b = new byte[4096];
                int n;
                while ((n = in.read(b)) > 0) { bo.write(b, 0, n); if (bo.size() > 65536) throw new Exception("beklenmeyen dosya"); }
                JSONObject o = new JSONObject(new String(bo.toByteArray(), StandardCharsets.UTF_8));
                String v = o.getString("v");
                if (!v.matches("\\d+\\.\\d+\\.\\d+")) throw new Exception("sürüm okunamadı");
                return new JSONObject().put("ok", true).put("v", v).put("not", o.optString("not", "")).toString();
            } finally { c.disconnect(); }
        } catch (Exception e) { return "{\"ok\":false}"; }
    }

    static File dosya(Context c) { return new File(new File(c.getCacheDir(), "guncelleme"), "MG-Security-PRO.apk"); }

    /** İndirir ve bu uygulamanın daha yeni bir sürümü olduğunu denetler. */
    static File indir(Context c, Ilerleme il) throws Exception {
        File f = dosya(c), t = new File(f.getPath() + ".tmp"), d = f.getParentFile();
        if (d != null && !d.exists() && !d.mkdirs()) throw new Exception("klasör oluşturulamadı");
        f.delete();
        HttpURLConnection h = ac(KOK + "MG-Security-PRO.apk");
        try (InputStream in = h.getInputStream(); FileOutputStream out = new FileOutputStream(t)) {
            long top = h.getContentLength(), al = 0;
            byte[] b = new byte[1 << 16];
            int n, son = -1;
            while ((n = in.read(b)) > 0) {
                out.write(b, 0, n);
                al += n;
                int y = top > 0 ? (int) (al * 100 / top) : 0;
                if (y != son) { son = y; il.yuzde(y); }
            }
            if (top > 0 && al != top) throw new Exception("indirme yarıda kaldı");
        } catch (Exception e) { t.delete(); throw e; } finally { h.disconnect(); }
        PackageInfo p = c.getPackageManager().getPackageArchiveInfo(t.getPath(), 0), ben = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
        if (p == null || !c.getPackageName().equals(p.packageName)) { t.delete(); throw new Exception("indirilen dosya bozuk"); }
        long yeni = Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode, eski = Build.VERSION.SDK_INT >= 28 ? ben.getLongVersionCode() : ben.versionCode;
        if (yeni <= eski) { t.delete(); throw new Exception("zaten güncel"); }
        if (!t.renameTo(f)) { t.delete(); throw new Exception("dosya yazılamadı"); }
        return f;
    }
}
