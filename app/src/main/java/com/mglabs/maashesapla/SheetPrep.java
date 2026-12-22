package com.mglabs.maashesapla;

import java.util.Arrays;

/**
 * Çizelge fotoğrafını okumaya hazırlama (Android'e bağlı değil; bilgisayarda da test edilir).
 *  - analyze: yazı yüksekliği ve eğiklik açısı tahmini (küçültülmüş gri görüntüde)
 *  - binarize: Gauss ağırlıklı uyarlamalı eşik + uzun tablo çizgilerini silme
 */
public final class SheetPrep {
    private SheetPrep() { }

    /** Gri (0-255) görüntüde Gauss ağırlıklı yerel ortalama (3 kez kutu bulanıklığı). */
    static short[] blur(byte[] g, int W, int H, double sigma) {
        int bw = Math.max(3, (int) Math.round(Math.sqrt(4 * sigma * sigma + 1)) | 1), br = bw >> 1;
        short[] a = new short[W * H], b = new short[W * H];
        for (int i = 0; i < a.length; i++) a[i] = (short) (g[i] & 255);
        for (int k = 0; k < 3; k++) {
            for (int y = 0; y < H; y++) {
                int o = y * W, sum = 0;
                for (int x = -br; x <= br; x++) sum += a[o + Math.min(W - 1, Math.max(0, x))];
                for (int x = 0; x < W; x++) {
                    b[o + x] = (short) ((sum + bw / 2) / bw);
                    sum += a[o + Math.min(W - 1, x + br + 1)] - a[o + Math.max(0, x - br)];
                }
            }
            for (int x = 0; x < W; x++) {
                int sum = 0;
                for (int y = -br; y <= br; y++) sum += b[Math.min(H - 1, Math.max(0, y)) * W + x];
                for (int y = 0; y < H; y++) {
                    a[y * W + x] = (short) ((sum + bw / 2) / bw);
                    sum += b[Math.min(H - 1, y + br + 1) * W + x] - b[Math.max(0, y - br) * W + x];
                }
            }
        }
        return a;
    }

    /** Siyah-beyaz: 1 = yazı. scale: test görüntüsüne göre büyütme (3 = 1600 px genişlikteki çizelgenin 3 katı). */
    public static byte[] binarize(byte[] g, int W, int H, double scale, int lineH, int lineV) {
        double sigma = 6.5 * scale / 3;
        short[] m = blur(g, W, H, sigma);
        byte[] bin = new byte[W * H];
        for (int i = 0; i < bin.length; i++) if ((g[i] & 255) <= m[i] - 15) bin[i] = 1;
        m = null;
        int LH = lineH > 0 ? lineH : (int) Math.round(80 * scale / 3), LV = lineV > 0 ? lineV : (int) Math.round(60 * scale / 3);
        byte[] kill = new byte[W * H];
        for (int y = 0; y < H; y++) {
            int x = 0, o = y * W;
            while (x < W) {
                if (bin[o + x] == 0) { x++; continue; }
                int e = x; while (e < W && bin[o + e] != 0) e++;
                if (e - x >= LH) for (int k = x; k < e; k++) kill[o + k] = 1;
                x = e;
            }
        }
        for (int x = 0; x < W; x++) {
            int y = 0;
            while (y < H) {
                if (bin[y * W + x] == 0) { y++; continue; }
                int e = y; while (e < H && bin[e * W + x] != 0) e++;
                if (e - y >= LV) for (int k = y; k < e; k++) kill[k * W + x] = 1;
                y = e;
            }
        }
        for (int i = 0; i < bin.length; i++) if (kill[i] != 0) bin[i] = 0;
        return bin;
    }

    /**
     * Küçültülmüş (yaklaşık 1600 px genişlik) gri görüntüde: { ortanca harf yüksekliği (px), eğiklik (derece) }.
     * Harf yüksekliği bağlı bileşenlerden, eğiklik yatay izdüşüm keskinliğinden bulunur.
     */
    public static double[] analyze(byte[] g, int W, int H) {
        byte[] bin = binarize(g, W, H, 1.0, Math.max(20, W / 30), Math.max(14, H / 30));
        // bağlı bileşenler (4-komşu), yalnız kutu boyutları
        int[] lab = new int[W * H];
        int[] stack = new int[W * H];
        int n = 0;
        int[] hs = new int[200000]; int hn = 0;
        int black = 0;
        for (int i = 0; i < bin.length; i++) if (bin[i] != 0) black++;
        int[] bx = new int[black], by = new int[black]; int bn = 0;
        for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
            int i = y * W + x;
            if (bin[i] == 0 || lab[i] != 0) continue;
            n++;
            int sp = 0; stack[sp++] = i; lab[i] = n;
            int x0 = x, x1 = x, y0 = y, y1 = y, cnt = 0;
            while (sp > 0) {
                int j = stack[--sp]; int jx = j % W, jy = j / W; cnt++;
                if (jx < x0) x0 = jx; if (jx > x1) x1 = jx; if (jy < y0) y0 = jy; if (jy > y1) y1 = jy;
                if (jx > 0 && bin[j - 1] != 0 && lab[j - 1] == 0) { lab[j - 1] = n; stack[sp++] = j - 1; }
                if (jx < W - 1 && bin[j + 1] != 0 && lab[j + 1] == 0) { lab[j + 1] = n; stack[sp++] = j + 1; }
                if (jy > 0 && bin[j - W] != 0 && lab[j - W] == 0) { lab[j - W] = n; stack[sp++] = j - W; }
                if (jy < H - 1 && bin[j + W] != 0 && lab[j + W] == 0) { lab[j + W] = n; stack[sp++] = j + W; }
            }
            int w = x1 - x0 + 1, h = y1 - y0 + 1;
            if (h >= 5 && h <= 80 && w >= 2 && w <= h * 1.6 && cnt >= 8 && hn < hs.length) hs[hn++] = h;
            if (h >= 4 && h <= 80 && w <= 120 && bn < black) { bx[bn] = (x0 + x1) / 2; by[bn] = y1; bn++; } // yazı tabanı noktaları
        }
        double ch = 0;
        if (hn > 0) { int[] c = Arrays.copyOf(hs, hn); Arrays.sort(c); ch = c[hn / 2]; }
        // eğiklik: tabanların izdüşümü en keskin olan açı (−6°…+6°)
        double best = -1, ang = 0;
        int bins = H + W;
        for (double a = -6; a <= 6.001; a += 0.2) {
            double r = Math.toRadians(a), si = Math.sin(r), co = Math.cos(r);
            int[] hist = new int[bins * 2];
            for (int k = 0; k < bn; k++) { int yy = (int) Math.round(by[k] * co - bx[k] * si) + bins; if (yy >= 0 && yy < hist.length) hist[yy]++; }
            double v = 0; for (int q : hist) v += (double) q * q;
            if (v > best) { best = v; ang = a; }
        }
        return new double[]{ch, ang};
    }

    /** Gri görüntüyü yeniden boyutlandır: büyütmede kübik (OpenCV INTER_CUBIC gibi), küçültmede alan ortalaması. */
    public static byte[] resize(byte[] g, int W, int H, int nW, int nH) {
        if (nW <= W && nH <= H) return area(g, W, H, nW, nH);
        int[][] hx = taps(W, nW); float[][] wx = wts(W, nW);
        int[][] hy = taps(H, nH); float[][] wy = wts(H, nH);
        short[] tmp = new short[nW * H];
        for (int y = 0; y < H; y++) {
            int o = y * W, q = y * nW;
            for (int x = 0; x < nW; x++) {
                int[] t = hx[x]; float[] w = wx[x];
                tmp[q + x] = (short) Math.round((g[o + t[0]] & 255) * w[0] + (g[o + t[1]] & 255) * w[1] + (g[o + t[2]] & 255) * w[2] + (g[o + t[3]] & 255) * w[3]);
            }
        }
        byte[] out = new byte[nW * nH];
        for (int y = 0; y < nH; y++) {
            int[] t = hy[y]; float[] w = wy[y];
            int a0 = t[0] * nW, a1 = t[1] * nW, a2 = t[2] * nW, a3 = t[3] * nW, q = y * nW;
            for (int x = 0; x < nW; x++) {
                float v = tmp[a0 + x] * w[0] + tmp[a1 + x] * w[1] + tmp[a2 + x] * w[2] + tmp[a3 + x] * w[3];
                int iv = Math.round(v); out[q + x] = (byte) (iv < 0 ? 0 : iv > 255 ? 255 : iv);
            }
        }
        return out;
    }
    /** resize ile birebir aynı sonuç, yalnız y0..y1 satırları (bütün büyük görüntü bellekte tutulmasın) */
    public static byte[] resizeRows(byte[] g, int W, int H, int nW, int nH, int y0, int y1) {
        if (nW <= W && nH <= H) {
            byte[] out = new byte[nW * (y1 - y0)];
            for (int y = y0; y < y1; y++) areaRow(g, W, H, nW, nH, y, out, (y - y0) * nW);
            return out;
        }
        int[][] hx = taps(W, nW); float[][] wx = wts(W, nW);
        int[][] hy = taps(H, nH); float[][] wy = wts(H, nH);
        int a0 = hy[y0][0], b0 = hy[y1 - 1][3] + 1;
        short[] tmp = new short[nW * (b0 - a0)];
        for (int y = a0; y < b0; y++) {
            int o = y * W, q = (y - a0) * nW;
            for (int x = 0; x < nW; x++) {
                int[] t = hx[x]; float[] w = wx[x];
                tmp[q + x] = (short) Math.round((g[o + t[0]] & 255) * w[0] + (g[o + t[1]] & 255) * w[1] + (g[o + t[2]] & 255) * w[2] + (g[o + t[3]] & 255) * w[3]);
            }
        }
        byte[] out = new byte[nW * (y1 - y0)];
        for (int y = y0; y < y1; y++) {
            int[] t = hy[y]; float[] w = wy[y];
            int p0 = (t[0] - a0) * nW, p1 = (t[1] - a0) * nW, p2 = (t[2] - a0) * nW, p3 = (t[3] - a0) * nW, q = (y - y0) * nW;
            for (int x = 0; x < nW; x++) {
                int iv = Math.round(tmp[p0 + x] * w[0] + tmp[p1 + x] * w[1] + tmp[p2 + x] * w[2] + tmp[p3 + x] * w[3]);
                out[q + x] = (byte) (iv < 0 ? 0 : iv > 255 ? 255 : iv);
            }
        }
        return out;
    }
    private static int[][] taps(int n, int m) {
        int[][] r = new int[m][4]; double k = (double) n / m;
        for (int i = 0; i < m; i++) { double s = (i + 0.5) * k - 0.5; int f = (int) Math.floor(s); for (int j = 0; j < 4; j++) r[i][j] = Math.min(n - 1, Math.max(0, f - 1 + j)); }
        return r;
    }
    private static float[][] wts(int n, int m) {
        float[][] r = new float[m][4]; double k = (double) n / m, A = -0.75;
        for (int i = 0; i < m; i++) {
            double s = (i + 0.5) * k - 0.5; double t = s - Math.floor(s);
            double[] d = {1 + t, t, 1 - t, 2 - t};
            for (int j = 0; j < 4; j++) { double x = d[j]; r[i][j] = (float) (x <= 1 ? ((A + 2) * x - (A + 3)) * x * x + 1 : ((A * x - 5 * A) * x + 8 * A) * x - 4 * A); }
        }
        return r;
    }
    private static byte[] area(byte[] g, int W, int H, int nW, int nH) {
        byte[] out = new byte[nW * nH];
        for (int y = 0; y < nH; y++) areaRow(g, W, H, nW, nH, y, out, y * nW);
        return out;
    }
    private static void areaRow(byte[] g, int W, int H, int nW, int nH, int y, byte[] out, int o) {
        int y0 = y * H / nH, y1 = Math.max(y0 + 1, (y + 1) * H / nH);
        for (int x = 0; x < nW; x++) {
            int x0 = x * W / nW, x1 = Math.max(x0 + 1, (x + 1) * W / nW); long s = 0; int c = 0;
            for (int yy = y0; yy < y1; yy++) for (int xx = x0; xx < x1; xx++) { s += g[yy * W + xx] & 255; c++; }
            out[o + x] = (byte) (s / c);
        }
    }
    /** Merkez etrafında döndür (derece, saat yönünün tersi pozitif), aynı boyut, boşluklar beyaz. */
    public static byte[] rotate(byte[] g, int W, int H, double deg) {
        double r = Math.toRadians(deg), co = Math.cos(r), si = Math.sin(r), cx = W / 2.0, cy = H / 2.0;
        byte[] out = new byte[W * H];
        for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
            double dx = x - cx, dy = y - cy;
            double sx = co * dx - si * dy + cx, sy = si * dx + co * dy + cy;
            int x0 = (int) Math.floor(sx), y0 = (int) Math.floor(sy);
            if (x0 < 0 || y0 < 0 || x0 >= W - 1 || y0 >= H - 1) { out[y * W + x] = (byte) 255; continue; }
            double fx = sx - x0, fy = sy - y0;
            int i = y0 * W + x0;
            double v = (g[i] & 255) * (1 - fx) * (1 - fy) + (g[i + 1] & 255) * fx * (1 - fy) + (g[i + W] & 255) * (1 - fx) * fy + (g[i + W + 1] & 255) * fx * fy;
            out[y * W + x] = (byte) Math.round(v);
        }
        return out;
    }

    /** Okuma planı: yazı yüksekliği, eğiklik, büyütme ve şerit bölümü. */
    public static final class Plan { public double charH, angle, scale; public int W, H, nb, bh, ov; }
    public static double TARGET = 27; // test çizelgesinde en iyi sonucu veren yazı yüksekliği (px)
    public static Plan plan(byte[] g, int W0, int H0) {
        double k0 = Math.min(1, 1600.0 / Math.max(W0, H0));
        int sw = Math.max(1, (int) Math.round(W0 * k0)), sh = Math.max(1, (int) Math.round(H0 * k0));
        byte[] sm = k0 < 1 ? resize(g, W0, H0, sw, sh) : g;
        double[] an = analyze(sm, sw, sh);
        Plan p = new Plan();
        p.charH = an[0] / k0;
        p.angle = Math.abs(an[1]) >= 0.4 ? an[1] : 0;
        double sc = p.charH > 0 ? TARGET / p.charH : 4800.0 / W0;
        sc = Math.max(0.5, Math.min(4, sc));
        if (Math.max(W0, H0) * sc > 7000) sc = 7000.0 / Math.max(W0, H0);
        p.scale = sc; p.W = (int) Math.round(W0 * sc); p.H = (int) Math.round(H0 * sc);
        p.nb = Math.max(1, Math.min(6, (int) Math.round(p.H / 900.0)));
        p.bh = (p.H + p.nb - 1) / p.nb;
        p.ov = (int) Math.round(TARGET * 3);
        return p;
    }
}
