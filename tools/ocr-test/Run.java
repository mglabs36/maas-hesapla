import com.mglabs.maashesapla.SheetPrep;
import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.File;

/** Android'deki SheetOcr.prepare ile aynı adımlar (gri -> analiz -> düzeltme -> büyütme -> şeritler). */
public class Run {
    public static void main(String[] a) throws Exception {
        BufferedImage im = ImageIO.read(new File(a[0])); String out = a[1];
        int W0 = im.getWidth(), H0 = im.getHeight();
        int[] px = im.getRGB(0, 0, W0, H0, null, 0, W0);
        byte[] g = new byte[W0 * H0];
        for (int i = 0; i < px.length; i++) { int p = px[i]; g[i] = (byte) ((((p >> 16) & 255) * 77 + ((p >> 8) & 255) * 150 + (p & 255) * 29) >> 8); }
        long t0 = System.currentTimeMillis();
        if (System.getenv("TGT") != null) SheetPrep.TARGET = Double.parseDouble(System.getenv("TGT"));
        SheetPrep.Plan pl = SheetPrep.plan(g, W0, H0);
        byte[] fixed = pl.angle != 0 ? SheetPrep.rotate(g, W0, H0, pl.angle) : g;
        BufferedImage fx = new BufferedImage(W0, H0, BufferedImage.TYPE_BYTE_GRAY); fx.getRaster().setDataElements(0, 0, W0, H0, fixed);
        ImageIO.write(fx, "jpg", new File(out + "_fix.jpg"));
        int W = pl.W, H = pl.H;
        byte[] big = SheetPrep.resize(fixed, W0, H0, W, H);
        System.out.println("{\"ch\":" + pl.charH + ",\"ang\":" + pl.angle + ",\"scale\":" + pl.scale + ",\"nb\":" + pl.nb + ",\"bh\":" + pl.bh + ",\"W\":" + W + ",\"H\":" + H + ",\"ov\":" + pl.ov + "}");
        for (int i = 0; i < pl.nb; i++) {
            int y0 = Math.max(0, i * pl.bh - pl.ov), y1 = Math.min(H, (i + 1) * pl.bh + pl.ov), hh = y1 - y0;
            byte[] bg = new byte[W * hh]; System.arraycopy(big, y0 * W, bg, 0, W * hh);
            byte[] bin = SheetPrep.binarize(bg, W, hh, 3.0, 0, 0);
            BufferedImage o = new BufferedImage(W, hh, BufferedImage.TYPE_BYTE_GRAY);
            byte[] q = new byte[W * hh]; for (int j = 0; j < q.length; j++) q[j] = (byte) (bin[j] != 0 ? 0 : 255);
            o.getRaster().setDataElements(0, 0, W, hh, q);
            ImageIO.write(o, "png", new File(out + "_b" + i + ".png"));
        }
        System.err.println("ms " + (System.currentTimeMillis() - t0));
    }
}
