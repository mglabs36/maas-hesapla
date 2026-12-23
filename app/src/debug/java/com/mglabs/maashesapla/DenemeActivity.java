package com.mglabs.maashesapla;

import android.app.Activity;
import android.os.Bundle;
import android.widget.FrameLayout;
import android.widget.LinearLayout;

/** Yalnız deneme derlemesi: widget'ı birkaç boyda gösterir. */
public class DenemeActivity extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setBackgroundColor(0xFF6A7C94);
        float d = getResources().getDisplayMetrics().density;
        int[][] boy = {{340, 150}, {260, 130}, {200, 104}};
        for (int[] x : boy) {
            FrameLayout f = new FrameLayout(this);
            f.addView(VardiyaWidget.gorunum(this, x[1] < 128).apply(getApplicationContext(), f));
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams((int) (x[0] * d), (int) (x[1] * d));
            p.setMargins((int) (12 * d), (int) (24 * d), 0, 0);
            l.addView(f, p);
        }
        setContentView(l);
    }
}
