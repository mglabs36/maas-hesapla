package com.mglabs.maashesapla;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/** Seçilen klasöre otomatik yedek. İki dosya durur: son hali ve en az bir hafta önceki hali. */
final class Yedek {
    private static final String SON = "MG-Security-PRO-yedek.json", ONCEKI = "MG-Security-PRO-yedek-onceki.json", TUR = "application/json";
    private static final long HAFTA = 7 * 86400000L;

    private Yedek() { }

    private static SharedPreferences p(Context c) { return c.getSharedPreferences("yedek", Context.MODE_PRIVATE); }

    /** Klasörü hatırla; adını ve içinde yedek olup olmadığını döndür. */
    static JSONObject sec(Context c, Uri agac) throws Exception {
        ContentResolver r = c.getContentResolver();
        r.takePersistableUriPermission(agac, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        String eski = p(c).getString("agac", null);
        p(c).edit().putString("agac", agac.toString()).putBoolean("bizim", false).apply();
        if (eski != null && !eski.equals(agac.toString())) birak(r, eski);
        String ad = "Seçilen klasör";
        try (Cursor q = r.query(kok(agac), new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
            if (q != null && q.moveToFirst() && q.getString(0) != null) ad = q.getString(0);
        }
        return new JSONObject().put("ok", true).put("ad", ad).put("var", bul(r, agac, SON) != null);
    }

    static void kapat(Context c) {
        String a = p(c).getString("agac", null);
        p(c).edit().clear().apply();
        if (a != null) birak(c.getContentResolver(), a);
    }

    private static void birak(ContentResolver r, String a) {
        try { r.releasePersistableUriPermission(Uri.parse(a), Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); } catch (Exception ignored) { }
    }

    private static Uri kok(Uri agac) { return DocumentsContract.buildDocumentUriUsingTree(agac, DocumentsContract.getTreeDocumentId(agac)); }

    private static Uri bul(ContentResolver r, Uri agac, String ad) {
        Uri l = DocumentsContract.buildChildDocumentsUriUsingTree(agac, DocumentsContract.getTreeDocumentId(agac));
        try (Cursor q = r.query(l, new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
            while (q != null && q.moveToNext()) if (ad.equals(q.getString(1))) return DocumentsContract.buildDocumentUriUsingTree(agac, q.getString(0));
        }
        return null;
    }

    private static byte[] oku(ContentResolver r, Uri u) throws Exception {
        try (InputStream in = r.openInputStream(u)) {
            if (in == null) throw new Exception("açılamadı");
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            int n;
            while ((n = in.read(b)) > 0) { o.write(b, 0, n); if (o.size() > 30 * 1024 * 1024) throw new Exception("dosya çok büyük"); }
            return o.toByteArray();
        }
    }

    private static void yaz(ContentResolver r, Uri agac, String ad, byte[] d) throws Exception {
        Uri u = bul(r, agac, ad);
        if (u == null) u = DocumentsContract.createDocument(r, kok(agac), TUR, ad);
        if (u == null) throw new Exception("dosya oluşturulamadı");
        try (OutputStream o = r.openOutputStream(u, "wt")) {
            if (o == null) throw new Exception("açılamadı");
            o.write(d);
        }
        if (!Arrays.equals(oku(r, u), d)) throw new Exception("dosya eksik yazıldı");
    }

    /** Yazar ve geri okuyup karşılaştırır. Başka kurulumdan kalan ya da bir haftadan eski yedek silinmeden önce "onceki" olarak saklanır. */
    static synchronized void kaydet(Context c, String json) throws Exception {
        String a = p(c).getString("agac", null);
        if (a == null) throw new Exception("klasör seçilmedi");
        ContentResolver r = c.getContentResolver();
        Uri agac = Uri.parse(a), son = bul(r, agac, SON);
        long now = System.currentTimeMillis();
        if (son != null && (!p(c).getBoolean("bizim", false) || now - p(c).getLong("onceki", 0) > HAFTA)) {
            byte[] e = oku(r, son);
            if (e.length > 2) yaz(r, agac, ONCEKI, e);
            p(c).edit().putLong("onceki", now).apply();
        }
        yaz(r, agac, SON, json.getBytes(StandardCharsets.UTF_8));
        p(c).edit().putBoolean("bizim", true).apply();
    }

    static String getir(Context c) throws Exception {
        String a = p(c).getString("agac", null);
        Uri u = a == null ? null : bul(c.getContentResolver(), Uri.parse(a), SON);
        if (u == null) throw new Exception("yedek bulunamadı");
        return new String(oku(c.getContentResolver(), u), StandardCharsets.UTF_8);
    }
}
