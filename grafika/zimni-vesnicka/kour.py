# Namalovaný kouř z komínů jako samostatné vrstvy: vyřízne dýmy (bílé, málo syté) v oknech nad komíny,
# pod nimi doplní pozadí normalizovanou konvolucí okolí + zrnem papíru. Použití viz README.md.
import cv2, numpy as np, sys, json
src, outdir = sys.argv[1], sys.argv[2]
im = cv2.imread(src); H, W = im.shape[:2]
f = im.astype(int); B, G, R = f[...,0], f[...,1], f[...,2]
white = ((B - R) < 24) & (R > 200)
# průsvitný vršek levého kouře přes les
rl = np.zeros_like(white); rl[112:162, 136:192] = True
white |= rl & (R > 165) & ((B - R) < 50)
boxes = {'kour-levy': (88, 92, 200, 246), 'kour-stredni': (510, 240, 595, 332), 'kour-pravy': (1340, 185, 1446, 302)}
full = np.zeros((H, W), np.uint8); meta = {}
for name, (x0, y0, x1, y1) in boxes.items():
    m = (white[y0:y1, x0:x1]).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3,3),np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    keep = [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 60 and st[i, cv2.CC_STAT_TOP] + st[i, cv2.CC_STAT_HEIGHT] > 8]
    m = np.isin(lab, keep).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((11,11),np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((7,7),np.uint8))
    # vyplnit díry
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); m[:] = 0; cv2.drawContours(m, cs, -1, 255, -1)
    m = cv2.dilate(m, np.ones((5,5),np.uint8))  # i světlý okraj
    full[y0:y1, x0:x1] = np.maximum(full[y0:y1, x0:x1], m)
    ys, xs = np.where(m > 0); bx0, by0, bx1, by1 = xs.min()+x0-3, ys.min()+y0-3, xs.max()+x0+4, ys.max()+y0+1
    meta[name] = (int(bx0), int(by0), int(bx1), int(by1))
# pozadí bez kouře
hole = cv2.dilate(full, np.ones((5,5),np.uint8)) > 0
w = (~hole).astype(np.float32); fim = im.astype(np.float32)
inp = fim.copy()
for sg in (6, 12, 24):
    num = cv2.GaussianBlur(fim * w[...,None], (0,0), sg); den = cv2.GaussianBlur(w, (0,0), sg)[...,None]
    est = num / np.maximum(den, 1e-4)
    inp = np.where(hole[...,None] & (den > 0.05), est, inp) if sg == 6 else np.where(hole[...,None] & (cv2.GaussianBlur(w, (0,0), 6)[...,None] <= 0.05), est, inp)
hp = im.astype(np.float32) - cv2.GaussianBlur(im.astype(np.float32), (0,0), 3)
donor = np.tile(hp[700:800, 220:420], (H//100+1, W//200+1, 1))[:H,:W] * 0.8
soft = cv2.GaussianBlur(cv2.dilate(full, np.ones((5,5),np.uint8)).astype(np.float32)/255, (0,0), 2)[...,None]
bg = im.astype(np.float32)*(1-soft) + (inp + donor)*soft
cv2.imwrite(outdir + '/pozadi-bez-koure.png', np.clip(bg,0,255).astype(np.uint8))
alpha = cv2.GaussianBlur(full.astype(np.float32), (0,0), 1.0)
for name, (bx0, by0, bx1, by1) in meta.items():
    spr = np.dstack([im[by0:by1, bx0:bx1], alpha[by0:by1, bx0:bx1].clip(0,255).astype(np.uint8)])
    cv2.imwrite(f'{outdir}/{name}.png', spr)
json.dump(meta, open(outdir + '/kour.json', 'w'), indent=1)
print(meta)
