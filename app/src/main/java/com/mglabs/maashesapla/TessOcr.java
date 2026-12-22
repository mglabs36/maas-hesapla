package com.mglabs.maashesapla;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Rect;

import com.googlecode.tesseract.android.ResultIterator;
import com.googlecode.tesseract.android.TessBaseAPI;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/**
 * Tesseract ile okuma (uygulamanın içinde, internetsiz). Çizelge, sayfada temizlenmiş
 * (siyah-beyaz, çizgisiz, büyütülmüş) görüntü olarak gelir.
 *  page : seyrek metin (bütün sayfa), Türkçe + İngilizce
 *  block: düz metin bloğu (isim sütunu), Türkçe + İngilizce
 *  cells: yalnız vardiya kodlarında geçen karakterler
 * Her okuma havuzdan bir Tesseract örneği alır (aynı anda birden çok şerit okunur).
 */
final class TessOcr {
    private static final String[] FILES = {"eng.traineddata", "tur.traineddata"};
    private static volatile File root;
    // Tesseract örnekleri dil başına havuzda tutulur ve iş bitince geri verilir; 20 sn boş kalınca bellekten atılır.
    // (Her iş parçacığı her kip için ayrı örnek tuttuğunda 12-15 örnek birikip telefonun belleğini dolduruyordu.)
    private static final int THREADS = threads();
    private static final Map<String, ArrayDeque<TessBaseAPI>> FREE = new HashMap<>();
    private static final ScheduledExecutorService CLEAN = Executors.newSingleThreadScheduledExecutor();
    private static ScheduledFuture<?> cleaner;
    private static final ExecutorService POOL = Executors.newFixedThreadPool(THREADS);

    // Aynı anda kaç okuma: en çok 3; az çekirdekli ya da az bellekli telefonda daha az
    private static int threads() {
        long heap = Runtime.getRuntime().maxMemory() >> 20;
        int c = Runtime.getRuntime().availableProcessors();
        return Math.max(1, Math.min(heap < 200 ? 1 : heap < 400 ? 2 : 3, c <= 2 ? c : c - 1));
    }
    static ExecutorService pool() { return POOL; }
    static int threadCount() { return THREADS; }

    /** Boştaki örnekleri bellekten at */
    static void trim() {
        List<TessBaseAPI> l = new ArrayList<>();
        synchronized (FREE) { for (ArrayDeque<TessBaseAPI> q : FREE.values()) { l.addAll(q); q.clear(); } }
        for (TessBaseAPI a : l) try { a.recycle(); } catch (Throwable ignored) { }
    }
    private static String lang(String mode) { return "grid#".equals(mode) ? "eng" : "cells".equals(mode) || "grid".equals(mode) ? "tur" : "tur+eng"; } // kodlarda Ü, Ö, İ var
    private static void release(String mode, TessBaseAPI a, boolean ok) {
        if (!ok) { try { a.recycle(); } catch (Throwable ignored) { } return; }
        try { a.clear(); } catch (Throwable ignored) { }
        synchronized (FREE) {
            FREE.computeIfAbsent(lang(mode), (k) -> new ArrayDeque<>()).push(a);
            if (cleaner != null) cleaner.cancel(false);
            cleaner = CLEAN.schedule(TessOcr::trim, 20, TimeUnit.SECONDS);
        }
    }

    private TessOcr() { }

    private static synchronized File root(Context c) throws Exception {
        if (root != null) return root;
        File r = new File(c.getFilesDir(), "tess");
        File td = new File(r, "tessdata");
        if (!td.exists() && !td.mkdirs()) throw new Exception("tessdata klasörü açılamadı");
        for (String f : FILES) {
            File out = new File(td, f);
            if (out.exists() && out.length() > 100000) continue;
            File tmp = new File(td, f + ".tmp");
            try (InputStream in = c.getAssets().open("tessdata/" + f); OutputStream os = new FileOutputStream(tmp)) {
                byte[] buf = new byte[1 << 16];
                int n;
                while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
            }
            if (!tmp.renameTo(out)) throw new Exception("tessdata yazılamadı");
        }
        root = r;
        return r;
    }

    private static TessBaseAPI api(Context c, String mode) throws Exception {
        String lang = lang(mode);
        TessBaseAPI a = null;
        List<TessBaseAPI> drop = new ArrayList<>();
        synchronized (FREE) {
            ArrayDeque<TessBaseAPI> q = FREE.get(lang);
            if (q != null) a = q.poll();
            // başka dile geçilirken boştaki eski örnekler birikmesin
            if (a == null) for (ArrayDeque<TessBaseAPI> o : FREE.values()) { TessBaseAPI x = o.pollLast(); if (x != null) { drop.add(x); break; } }
        }
        for (TessBaseAPI x : drop) x.recycle();
        if (a == null) {
            a = new TessBaseAPI();
            if (!a.init(root(c).getAbsolutePath(), lang, TessBaseAPI.OEM_LSTM_ONLY)) { a.recycle(); throw new Exception("Tesseract başlatılamadı"); }
        }
        if ("block".equals(mode)) a.setPageSegMode(TessBaseAPI.PageSegMode.PSM_SINGLE_BLOCK);
        else if (mode.startsWith("grid")) a.setPageSegMode(TessBaseAPI.PageSegMode.PSM_SINGLE_LINE);
        else a.setPageSegMode(TessBaseAPI.PageSegMode.PSM_SPARSE_TEXT);
        a.setVariable(TessBaseAPI.VAR_CHAR_WHITELIST, "grid#".equals(mode) ? "0123456789" : "cells".equals(mode) || mode.startsWith("grid") ? "0123OFYIİDRBTEUÜÖM." : "");
        return a;
    }

    static JSONArray words(Context c, Bitmap bmp, String mode) throws Exception {
        TessBaseAPI a = api(c, mode);
        boolean ok = false;
        try { JSONArray r = words(a, bmp, mode); ok = true; return r; } finally { release(mode, a, ok); }
    }
    private static JSONArray words(TessBaseAPI a, Bitmap bmp, String mode) throws Exception {
        Bitmap b = bmp.getConfig() == Bitmap.Config.ARGB_8888 ? bmp : bmp.copy(Bitmap.Config.ARGB_8888, false);
        a.setImage(b);
        a.getUTF8Text(); // tanımayı çalıştırır
        JSONArray out = new JSONArray();
        float minConf = "page".equals(mode) ? 10f : -2f;
        ResultIterator it = a.getResultIterator();
        if (it != null) {
            try {
                it.begin();
                do {
                    String t = it.getUTF8Text(TessBaseAPI.PageIteratorLevel.RIL_WORD);
                    if (t == null || t.trim().isEmpty()) continue;
                    float conf = it.confidence(TessBaseAPI.PageIteratorLevel.RIL_WORD);
                    if (conf <= minConf) continue;
                    Rect r = it.getBoundingRect(TessBaseAPI.PageIteratorLevel.RIL_WORD);
                    out.put(new JSONObject().put("t", t.trim()).put("x", r.left).put("y", r.top).put("w", r.width()).put("h", r.height()).put("c", conf / 100.0));
                } while (it.next(TessBaseAPI.PageIteratorLevel.RIL_WORD));
            } finally {
                it.delete();
            }
        }
        return out;
    }

    /**
     * Hücre mozaiği: her hücre kendi dikdörtgeninde tek satır olarak okunur (seyrek metin modunda
     * telefonda tek başına duran "1" gibi karakterler sık atlanıyordu). Sonuç, hücre ortasında bir kelime.
     */
    static JSONArray grid(Context c, Bitmap bmp, int sw, int sh, int cols, int n, boolean digits) throws Exception {
        String mode = digits ? "grid#" : "grid"; // digits: günlük toplam satırları (0-9)
        TessBaseAPI a = api(c, mode);
        boolean ok = false;
        try { JSONArray r = grid(a, bmp, sw, sh, cols, n); ok = true; return r; } finally { release(mode, a, ok); }
    }
    private static JSONArray grid(TessBaseAPI a, Bitmap bmp, int sw, int sh, int cols, int n) throws Exception {
        Bitmap b = bmp.getConfig() == Bitmap.Config.ARGB_8888 ? bmp : bmp.copy(Bitmap.Config.ARGB_8888, false);
        a.setImage(b);
        JSONArray out = new JSONArray();
        for (int k = 0; k < n; k++) {
            int x = (k % cols) * sw, y = (k / cols) * sh;
            int w = Math.min(sw, b.getWidth() - x), h = Math.min(sh, b.getHeight() - y);
            if (w <= 4 || h <= 4) continue;
            a.setRectangle(x, y, w, h);
            String t = a.getUTF8Text();
            t = t == null ? "" : t.replaceAll("\\s+", "");
            if (t.isEmpty()) {
                // tek karakter olarak bir kez daha (tek başına duran ince "1")
                a.setPageSegMode(TessBaseAPI.PageSegMode.PSM_SINGLE_CHAR);
                a.setRectangle(x, y, w, h);
                String t2 = a.getUTF8Text();
                a.setPageSegMode(TessBaseAPI.PageSegMode.PSM_SINGLE_LINE);
                t = t2 == null ? "" : t2.replaceAll("\\s+", "");
            }
            if (t.isEmpty()) continue;
            int conf = a.meanConfidence();
            out.put(new JSONObject().put("t", t).put("x", x + w / 2.0 - 1).put("y", y + h / 2.0 - 1).put("w", 2).put("h", 2).put("c", conf / 100.0));
        }
        return out;
    }
}
