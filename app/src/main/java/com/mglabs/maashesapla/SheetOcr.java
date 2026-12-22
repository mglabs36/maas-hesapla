package com.mglabs.maashesapla;

import android.content.Context;
import android.graphics.Bitmap;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Future;

/**
 * Android çizelge okuma hattı (bilgisayardaki testle birebir aynı adımlar, SheetPrep):
 * gri -> yazı boyu ve eğiklik -> düzeltme -> yazı ~27 px olacak şekilde büyütme ->
 * şeritler halinde siyah-beyaz ve çizgisiz görüntü -> Tesseract (tur+eng), aynı anda en çok 3 şerit.
 * Sonuç kelimeleri düzeltilmiş fotoğrafın koordinatlarındadır; sayfaya o fotoğraf gönderilir.
 */
final class SheetOcr {
    interface Progress { void at(float f); }

    private SheetOcr() { }

    static JSONObject run(Context c, Bitmap src, Progress pr) throws Exception {
        int W0 = src.getWidth(), H0 = src.getHeight();
        // satır satır: 12 MP fotoğrafta 48 MB'lık ara dizi açılmaz
        int[] px = new int[W0];
        byte[] g = new byte[W0 * H0];
        for (int y = 0, i = 0; y < H0; y++) {
            src.getPixels(px, 0, W0, 0, y, W0, 1);
            for (int x = 0; x < W0; x++, i++) { int p = px[x]; g[i] = (byte) ((((p >> 16) & 255) * 77 + ((p >> 8) & 255) * 150 + (p & 255) * 29) >> 8); }
        }
        px = null;
        SheetPrep.Plan pl = SheetPrep.plan(g, W0, H0);
        final byte[] fixed = pl.angle != 0 ? SheetPrep.rotate(g, W0, H0, pl.angle) : g;
        g = null;
        if (pr != null) pr.at(0.05f);
        final int W = pl.W, H = pl.H;
        final double sc = pl.scale;
        List<Future<List<JSONObject>>> jobs = new ArrayList<>();
        final int[] done = {0};
        for (int i = 0; i < pl.nb; i++) {
            final int bi = i, nb = pl.nb, bh = pl.bh, ov = pl.ov;
            jobs.add(TessOcr.pool().submit(() -> {
                int y0 = Math.max(0, bi * bh - ov), y1 = Math.min(H, (bi + 1) * bh + ov), hh = y1 - y0;
                byte[] bg = SheetPrep.resizeRows(fixed, W0, H0, W, H, y0, y1);
                byte[] bin = SheetPrep.binarize(bg, W, hh, 3.0, 0, 0);
                bg = null;
                Bitmap b = Bitmap.createBitmap(W, hh, Bitmap.Config.ARGB_8888);
                int[] q = new int[W];
                for (int y = 0; y < hh; y++) {
                    for (int x = 0, o = y * W; x < W; x++) q[x] = bin[o + x] != 0 ? 0xFF000000 : 0xFFFFFFFF;
                    b.setPixels(q, 0, W, 0, y, W, 1);
                }
                bin = null;
                JSONArray ws = TessOcr.words(c, b, "page");
                b.recycle();
                int lo = bi == 0 ? -1 : bi * bh, hi = bi == nb - 1 ? H + 1 : (bi + 1) * bh;
                List<JSONObject> out = new ArrayList<>();
                for (int k = 0; k < ws.length(); k++) {
                    JSONObject w = ws.getJSONObject(k);
                    double cy = y0 + w.getDouble("y") + w.getDouble("h") / 2;
                    if (cy < lo || cy >= hi) continue;
                    out.add(new JSONObject().put("t", w.getString("t")).put("x", w.getDouble("x") / sc).put("y", (y0 + w.getDouble("y")) / sc)
                            .put("w", w.getDouble("w") / sc).put("h", w.getDouble("h") / sc));
                }
                synchronized (done) { done[0]++; if (pr != null) pr.at(0.1f + 0.85f * done[0] / nb); }
                return out;
            }));
        }
        JSONArray words = new JSONArray();
        for (Future<List<JSONObject>> f : jobs) for (JSONObject o : f.get()) words.put(o);
        // sayfaya düzeltilmiş fotoğraf (gri) gönderilir; koordinatlar buna göre
        float ts = Math.min(1f, 3000f / Math.max(W0, H0));
        int tw = Math.max(1, Math.round(W0 * ts)), th = Math.max(1, Math.round(H0 * ts));
        byte[] small = ts < 1 ? SheetPrep.resize(fixed, W0, H0, tw, th) : fixed;
        int[] sp = new int[tw * th];
        for (int i = 0; i < sp.length; i++) { int v = small[i] & 255; sp[i] = 0xFF000000 | (v << 16) | (v << 8) | v; }
        Bitmap ob = Bitmap.createBitmap(sp, tw, th, Bitmap.Config.ARGB_8888);
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        ob.compress(Bitmap.CompressFormat.JPEG, 90, bo);
        ob.recycle();
        // yedek: ML Kit okuması (aynı düzeltilmiş görüntüde)
        JSONArray ml = new JSONArray();
        try {
            Bitmap mb = Bitmap.createBitmap(sp, tw, th, Bitmap.Config.ARGB_8888);
            JSONArray m0 = Ocr.words(mb, false);
            for (int k = 0; k < m0.length(); k++) {
                JSONObject w = m0.getJSONObject(k);
                ml.put(new JSONObject().put("t", w.getString("t")).put("x", w.getDouble("x") / ts).put("y", w.getDouble("y") / ts).put("w", w.getDouble("w") / ts).put("h", w.getDouble("h") / ts));
            }
            mb.recycle();
        } catch (Throwable ignored) { }
        return new JSONObject().put("ok", true).put("engine", "tess").put("words", words).put("mlkit", ml).put("w", W0).put("h", H0)
                .put("angle", pl.angle).put("scale", sc)
                .put("img", "data:image/jpeg;base64," + Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP));
    }
}
