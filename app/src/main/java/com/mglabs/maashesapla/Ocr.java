package com.mglabs.maashesapla;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorMatrix;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;

import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.TimeUnit;

/**
 * Çizelge okuma (ML Kit). iPhone'daki Vision okumasına yakın sonuç için:
 *  - fotoğraf hem bütün olarak hem de büyütülmüş 3x2 parçalar halinde okunur (küçük rakamlar kaçmaz),
 *  - kontrast artırılmış gri kopya da denenir,
 *  - yan yana hücrelerden birleşik okunan kelimeler ("112", "1OFF") harf kutularına göre ayrılır,
 *  - aynı yeri gösteren sonuçlardan güveni yüksek olan tutulur.
 * Çağıran iş parçacığı ana iş parçacığı olmamalı.
 */
final class Ocr {
    private static TextRecognizer rec;
    private static synchronized TextRecognizer rec() {
        if (rec == null) rec = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        return rec;
    }

    static final class W {
        String t; float x, y, w, h, conf;
        W(String t, float x, float y, float w, float h, float conf) { this.t = t; this.x = x; this.y = y; this.w = w; this.h = h; this.conf = conf; }
        float cx() { return x + w / 2; }
        float cy() { return y + h / 2; }
    }

    private static Text run(Bitmap b) throws Exception {
        return Tasks.await(rec().process(InputImage.fromBitmap(b, 0)), 45, TimeUnit.SECONDS);
    }

    /** Bir okumanın kelimelerini, birleşik hücreleri ayırarak listeye ekler. k: ölçek, ox/oy: kaydırma */
    private static void collect(Text text, float k, float ox, float oy, List<W> out) {
        for (Text.TextBlock bl : text.getTextBlocks()) for (Text.Line ln : bl.getLines()) for (Text.Element el : ln.getElements()) {
            Rect r = el.getBoundingBox();
            if (r == null) continue;
            float conf = 0.5f;
            try { conf = el.getConfidence(); } catch (Throwable ignored) { }
            List<Text.Symbol> sy = null;
            try { sy = el.getSymbols(); } catch (Throwable ignored) { }
            if (sy != null && sy.size() >= 2) {
                // harfler arasındaki boşluk harf yüksekliğine göre büyükse orası iki ayrı hücredir
                List<Rect> boxes = new ArrayList<>();
                for (Text.Symbol s : sy) boxes.add(s.getBoundingBox());
                boolean ok = true;
                for (Rect b : boxes) if (b == null) { ok = false; break; }
                if (ok) {
                    float[] hs = new float[boxes.size()];
                    for (int i = 0; i < hs.length; i++) hs[i] = boxes.get(i).height();
                    Arrays.sort(hs);
                    float hMed = Math.max(4, hs[hs.length / 2]);
                    int start = 0;
                    for (int i = 1; i <= sy.size(); i++) {
                        boolean cut = i == sy.size();
                        if (!cut) {
                            float gap = boxes.get(i).left - boxes.get(i - 1).right;
                            cut = gap > hMed * 0.55f;
                        }
                        if (cut) {
                            StringBuilder sb = new StringBuilder();
                            int L = Integer.MAX_VALUE, T = Integer.MAX_VALUE, R = Integer.MIN_VALUE, B = Integer.MIN_VALUE;
                            for (int j = start; j < i; j++) {
                                sb.append(sy.get(j).getText());
                                Rect b = boxes.get(j);
                                L = Math.min(L, b.left); T = Math.min(T, b.top); R = Math.max(R, b.right); B = Math.max(B, b.bottom);
                            }
                            if (i - start < sy.size()) { T = Math.min(T, r.top); B = Math.max(B, r.bottom); }
                            out.add(new W(sb.toString(), ox + L * k, oy + T * k, (R - L) * k, (B - T) * k, conf));
                            start = i;
                        }
                    }
                    continue;
                }
            }
            out.add(new W(el.getText(), ox + r.left * k, oy + r.top * k, r.width() * k, r.height() * k, conf));
        }
    }

    private static Bitmap scaled(Bitmap src, Rect part, float k) {
        int w = Math.max(1, Math.round(part.width() * k)), h = Math.max(1, Math.round(part.height() * k));
        Bitmap out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(out);
        c.drawColor(Color.WHITE);
        Paint p = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
        c.drawBitmap(src, part, new RectF(0, 0, w, h), p);
        return out;
    }

    private static Bitmap contrast(Bitmap src) {
        Bitmap out = Bitmap.createBitmap(src.getWidth(), src.getHeight(), Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(out);
        ColorMatrix gray = new ColorMatrix();
        gray.setSaturation(0);
        float k = 1.6f, t = -0.3f * 255f;
        ColorMatrix con = new ColorMatrix(new float[]{k, 0, 0, 0, t, 0, k, 0, 0, t, 0, 0, k, 0, t, 0, 0, 0, 1, 0});
        gray.postConcat(con);
        Paint p = new Paint();
        p.setColorFilter(new ColorMatrixColorFilter(gray));
        c.drawBitmap(src, 0, 0, p);
        return out;
    }

    private static float iou(W a, W b) {
        float x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y), x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h);
        if (x2 <= x1 || y2 <= y1) return 0;
        float in = (x2 - x1) * (y2 - y1);
        return in / (a.w * a.h + b.w * b.h - in);
    }

    /** Kelimeler: fotoğraf koordinatlarında (sol üst köşe, piksel) */
    static JSONArray words(Bitmap bmp, boolean full) throws Exception {
        List<W> base = new ArrayList<>();
        collect(run(bmp), 1, 0, 0, base);
        if (!full) return json(base);
        int W0 = bmp.getWidth(), H0 = bmp.getHeight();
        // 1) büyütülmüş parçalar (3 sütun x 2 satır, %18 bindirme): küçük yazılar için
        List<W> tiles = new ArrayList<>();
        int cols = W0 >= H0 ? 3 : 2, rows = W0 >= H0 ? 2 : 3;
        float tw = W0 / (float) cols, th = H0 / (float) rows, ovx = tw * 0.18f, ovy = th * 0.18f;
        for (int ry = 0; ry < rows; ry++) for (int cx = 0; cx < cols; cx++) {
            int l = Math.max(0, Math.round(cx * tw - ovx)), t = Math.max(0, Math.round(ry * th - ovy));
            int r = Math.min(W0, Math.round((cx + 1) * tw + ovx)), b = Math.min(H0, Math.round((ry + 1) * th + ovy));
            Rect part = new Rect(l, t, r, b);
            float k = Math.min(2.2f, 2400f / Math.max(part.width(), part.height()));
            if (k < 1.05f) k = 1.05f;
            Bitmap tb = scaled(bmp, part, k);
            List<W> got = new ArrayList<>();
            try { collect(run(tb), 1f / k, l, t, got); } catch (Exception ignored) { }
            tb.recycle();
            // parçanın iç bölgesinde kalanları al (bindirmede iki kez sayılmasın)
            float cl = cx == 0 ? -1 : cx * tw - ovx / 2, cr = cx == cols - 1 ? W0 + 1 : (cx + 1) * tw + ovx / 2;
            float ct = ry == 0 ? -1 : ry * th - ovy / 2, cb = ry == rows - 1 ? H0 + 1 : (ry + 1) * th + ovy / 2;
            for (W w : got) {
                boolean edge = w.x <= l + 2 && l > 0 || w.x + w.w >= r - 2 && r < W0 || w.y <= t + 2 && t > 0 || w.y + w.h >= b - 2 && b < H0;
                if (!edge && w.cx() >= cl && w.cx() < cr && w.cy() >= ct && w.cy() < cb) tiles.add(w);
            }
        }
        // 2) kontrastlı gri kopya (soluk ve renkli hücreler için)
        List<W> con = new ArrayList<>();
        try { Bitmap cb2 = contrast(bmp); collect(run(cb2), 1, 0, 0, con); cb2.recycle(); } catch (Exception ignored) { }
        // Birleştir: parça okuması esas; bütün okumadan ve kontrastlı okumadan, parçalarla çakışmayan kelimeler eklenir
        List<W> out = new ArrayList<>(tiles);
        for (List<W> extra : Arrays.asList(base, con)) {
            for (W w : extra) {
                W hit = null; float best = 0;
                for (W o : out) { float v = iou(w, o); if (v > best) { best = v; hit = o; } }
                if (hit == null || best < 0.25f) out.add(w);
                else if (w.conf > hit.conf + 0.15f && w.t.length() >= hit.t.length()) { out.remove(hit); out.add(w); }
            }
        }
        return json(out);
    }

    private static JSONArray json(List<W> list) throws Exception {
        JSONArray a = new JSONArray();
        for (W w : list) {
            if (w.t == null || w.t.trim().isEmpty()) continue;
            a.put(new JSONObject().put("t", w.t).put("x", w.x).put("y", w.y).put("w", w.w).put("h", w.h).put("c", w.conf));
        }
        return a;
    }
}
