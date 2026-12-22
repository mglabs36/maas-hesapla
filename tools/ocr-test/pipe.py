# Android'deki yerel okuma hattının bilgisayardaki eşi: Java hazırlığı + Tesseract (tur+eng, psm 11) -> sonuç JSON
import json, subprocess, sys, base64, concurrent.futures as cf, pytesseract
from PIL import Image
img, out = sys.argv[1], sys.argv[2]
r = subprocess.run(['java','-cp','/home/claude/jtest/out','Run',img,'/tmp/jp'],capture_output=True,text=True)
meta = json.loads([l for l in r.stdout.splitlines() if l.startswith('{')][0])
def ocr(i):
    im = Image.open(f'/tmp/jp_b{i}.png')
    d = pytesseract.image_to_data(im, lang='tur+eng', config='--psm 11 --tessdata-dir /home/claude/tesseract-ocr/tessdata_fast', output_type=pytesseract.Output.DICT)
    return [(d['text'][k], d['left'][k], d['top'][k], d['width'][k], d['height'][k]) for k in range(len(d['text'])) if d['text'][k].strip() and float(d['conf'][k]) > 10]
nb, bh, ov, sc, H = meta['nb'], meta['bh'], meta['ov'], meta['scale'], meta['H']
words = []
with cf.ThreadPoolExecutor(3) as ex:
    for i, ws in enumerate(ex.map(ocr, range(nb))):
        y0 = max(0, i*bh - ov); lo = -1 if i == 0 else i*bh; hi = H+1 if i == nb-1 else (i+1)*bh
        for t,x,y,w,h in ws:
            cy = y0 + y + h/2
            if lo <= cy < hi: words.append({'t':t,'x':x/sc,'y':(y0+y)/sc,'w':w/sc,'h':h/sc})
fx = Image.open('/tmp/jp_fix.jpg')
res = {'ok':True,'engine':'tess','words':words,'w':fx.size[0],'h':fx.size[1],'img':'data:image/jpeg;base64,'+base64.b64encode(open('/tmp/jp_fix.jpg','rb').read()).decode()}
json.dump(res, open(out,'w')); print(meta, len(words), 'kelime')
