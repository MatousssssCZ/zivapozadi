import cv2, numpy as np, sys
src, out = sys.argv[1], sys.argv[2]
im = cv2.imread(src); H, W = im.shape[:2]
hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
mask = np.zeros((H, W), np.uint8)
for (x0, y0, x1, y1) in [(774, 464, 854, 552), (872, 402, 948, 457)]:
    sub = hsv[y0:y1, x0:x1]
    h, s, v = sub[..., 0].astype(int), sub[..., 1].astype(int), sub[..., 2].astype(int)
    fig = (~((h >= 95) & (h <= 125)) & (s > 40)) | (v < 120)
    m = fig.astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] < 25: continue
        pts = np.column_stack(np.where(lab == i))[:, ::-1]
        hull = cv2.convexHull(pts.astype(np.int32))
        cv2.fillConvexPoly(m, hull, 255)
    m = cv2.dilate(m, np.ones((7, 7), np.uint8))
    mask[y0:y1, x0:x1] = np.maximum(mask[y0:y1, x0:x1], m)
cv2.imwrite('retouch_mask.png', mask)
base = cv2.inpaint(im, mask, 9, cv2.INPAINT_NS).astype(np.float32)
# zrno papíru: vysokofrekvenční složka z čistého sněhu kousek vedle (stejná výška v obraze)
f = im.astype(np.float32); hp = f - cv2.GaussianBlur(f, (0, 0), 3)
patch = hp[700:800, 220:420]  # čistý sníh v popředí (bez kolejí a předmětů)
donor = np.tile(patch, (H // 100 + 1, W // 200 + 1, 1))[:H, :W] * 0.8
soft = cv2.GaussianBlur(mask.astype(np.float32) / 255, (0, 0), 2)[..., None]
res = base + donor * soft
res = f * (1 - soft) + res * soft
cv2.imwrite(out, np.clip(res, 0, 255).astype(np.uint8))
