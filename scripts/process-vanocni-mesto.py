"""
Pracovní podklady scény „Vánoční město“ (originály v grafika/vanocni-mesto/originaly se NEMĚNÍ).

Výstup do grafika/vanocni-mesto/pracovni:
 - pozadi.png: master 1672×941 zvětšený stejným měřítkem K = 1920/1672 na 1920×1081 a oříznutý
   o 1 spodní řádek na 1920×1080 (poměr stran zachován, žádné natažení; bod (x, y) masteru → (x·K, y·K)).
 - lampa.png: tělo lampy bez širokého poloprůhledného závoje (alfa tělesa se přemapuje, slabý závoj
   a halo zmizí, svit lampy se kreslí za běhu); oříznuto na obsah; kotva = pata podstavce.
 - porost.png: pravý strom s keři – zarovnaný podle kmene a paty (měřítko 0,8 kolem paty kmene,
   pata na místo stromu z referenčního náhledu), bez červeného závoje koruny a barevných lemů,
   bez osamocených zrnek; plátno scény 1920×1080.
 - porost-levy.png: levý keř v popředí (dodán zarovnaný na master), stejné měřítko K.
 - kontrola-*.png: drafty po opravě na bílém, tmavém, barevném a skutečném pozadí.
 - podklady.json: měřítko, ořez, kotvy a transformace (pro generátor scény).
Spuštění: python3 -I scripts/process-vanocni-mesto.py
"""
import json, os
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = 'grafika/vanocni-mesto/originaly', 'grafika/vanocni-mesto/pracovni'
os.makedirs(OUT, exist_ok=True)
W0, H0 = 1672, 941
K = 1920 / W0
bg0 = Image.open(f'{SRC}/background_master.png').convert('RGB'); assert bg0.size == (W0, H0)
Hs = round(H0 * K)  # 1081
bg = bg0.resize((1920, Hs), Image.LANCZOS).crop((0, 0, 1920, 1080)); bg.save(f'{OUT}/pozadi.png')
meta = {'src': [W0, H0], 'K': K, 'crop': {'scaled': [1920, Hs], 'top': 0, 'bottom': Hs - 1080, 'note': 'stejné měřítko K v obou osách, ořez spodních řádků'}}

# ---------------------------------------------------------------- lampa
la = np.asarray(Image.open(f'{SRC}/lamp_DRAFT.png').convert('RGBA')).astype(float)
a = la[..., 3]
# tělo: alfa ≥ ~200 (kov, sklo, sníh); závoj: nízká alfa kolem. Hrana tělesa měkce 110 → 245.
body = np.clip((a - 110) / (245 - 110), 0, 1)
# odstranit drobné ostrůvky závoje mimo těleso (jen spojité okolí neprůhledného jádra)
core = Image.fromarray((a >= 200).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(7))
body *= np.asarray(core) > 0
# barvy hran: polopropustné okraje mají v sobě tmavé pozadí závoje – barvu převezmi z nejbližšího jádra
rgb = la[..., :3].copy()
solid = a >= 235
blur_rgb = np.stack([np.asarray(Image.fromarray((rgb[..., c] * solid).astype(np.uint8)).filter(ImageFilter.BoxBlur(3))).astype(float) for c in range(3)], -1)
blur_w = np.asarray(Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(3))).astype(float) / 255
fill = blur_rgb / np.maximum(blur_w[..., None], 1e-3)
edge = (body > 0) & ~solid & (blur_w > 0.05)
rgb[edge] = fill[edge]
out = np.dstack([rgb, body * 255]).clip(0, 255).astype(np.uint8)
ys, xs = np.where(out[..., 3] > 0)
x0, y0, x1, y1 = xs.min() - 2, ys.min() - 2, xs.max() + 3, ys.max() + 3
lamp = Image.fromarray(out).crop((x0, y0, x1, y1)); lamp.save(f'{OUT}/lampa.png')
# kotvy: pata (střed spodní hrany podstavce), střed svítícího skla (pro záři) – px výřezu
base_y = ys.max() + 1 - y0
glass = (la[..., :3].mean(-1) > 200) & (a > 200); gy, gx = np.where(glass[:700])
meta['lampa'] = {'w': lamp.size[0], 'h': lamp.size[1], 'foot': [round((xs.min() + xs.max()) / 2 - x0, 1), int(base_y)],
                 'glow': [round(float(gx.mean()) - x0, 1), round(float(gy.mean()) - y0, 1)], 'heightM': 4.2,
                 'note': 'halo odstraněno; záře se kreslí za běhu (svítící sklo = glow)'}

# ---------------------------------------------------------------- pravý porost
fg = np.asarray(Image.open(f'{SRC}/foreground_right_DRAFT.png').convert('RGBA')).astype(float)
fa = fg[..., 3]
rgbF = fg[..., :3].copy()
# červený poloprůhledný závoj koruny pryč (alfa < 40), čistě červené lemy pryč, zbytek beze změny
keep = fa >= 40
pure_red = (rgbF[..., 0] > 150) & (rgbF[..., 1] < 45) & (rgbF[..., 2] < 45) & (fa < 200)
keep &= ~pure_red
alpha = np.where(keep, np.clip((fa - 40) / (200 - 40), 0, 1) ** 0.8, 0)
alpha[fa >= 200] = fa[fa >= 200] / 255
# osamocená zrnka: jen to, co souvisí s hlavní hmotou (dilatace jádra)
mass = Image.fromarray((fa >= 200).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(15))
alpha *= np.asarray(mass) > 0
# barvy lemu převzít z neprůhledného okolí (žádné tmavé/červené obrysy na světlém pozadí)
solidF = fa >= 230
br = np.stack([np.asarray(Image.fromarray((rgbF[..., c] * solidF).astype(np.uint8)).filter(ImageFilter.BoxBlur(2))).astype(float) for c in range(3)], -1)
bw = np.asarray(Image.fromarray((solidF * 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(2))).astype(float) / 255
fillF = br / np.maximum(bw[..., None], 1e-3)
edgeF = (alpha > 0) & ~solidF & (bw > 0.08)
mix = np.clip(1 - alpha, 0, 1)[..., None] * 0.7
rgbF[edgeF] = rgbF[edgeF] * (1 - mix[edgeF]) + fillF[edgeF] * mix[edgeF]
clean = Image.fromarray(np.dstack([rgbF, alpha * 255]).clip(0, 255).astype(np.uint8))
# zarovnání: pata kmene draftu (1510, 775) → místo stromu z reference (1625, 795), měřítko 0,8
S, P0, P1 = 0.8, (1510.0, 775.0), (1625.0, 795.0)
# afinní zpětné zobrazení pro PIL: zdroj = (cíl − P1)/S + P0
inv = (1 / S, 0, P0[0] - P1[0] / S, 0, 1 / S, P0[1] - P1[1] / S)
al = clean.transform((W0, H0), Image.AFFINE, inv, resample=Image.BICUBIC)
# spodní okraj: zmenšený porost končí nad dolním okrajem – dotáhnout poslední řádky dolů (keře pokračují mimo obraz)
arr = np.asarray(al).copy(); last = int(P1[1] + S * (H0 - 1 - P0[1])) - 2
for y in range(last, H0): arr[y] = arr[last]
al = Image.fromarray(arr)
al.resize((1920, Hs), Image.LANCZOS).crop((0, 0, 1920, 1080)).save(f'{OUT}/porost.png')
ya, xa = np.where(arr[..., 3] > 8)
meta['porost'] = {'scale': S, 'trunkDraft': P0, 'trunkMaster': P1, 'bbox': [int(xa.min()), int(ya.min()), int(xa.max()), int(ya.max())],
                  'footY': P1[1], 'note': 'jedna přední vrstva (strom + keře); trasy chodců vedou za ní'}

# ---------------------------------------------------------------- levý keř (dodaný už zarovnaný na master; 1671 px → doplnit vpravo)
lf = Image.open(f'{SRC}/foreground_left.png').convert('RGBA')
canvas = Image.new('RGBA', (W0, H0)); canvas.paste(lf, (0, H0 - lf.size[1])); lf = canvas
lf.resize((1920, Hs), Image.LANCZOS).crop((0, 0, 1920, 1080)).save(f'{OUT}/porost-levy.png')
ya, xa = np.where(np.asarray(lf)[..., 3] > 8)
meta['porostLevy'] = {'bbox': [int(xa.min()), int(ya.min()), int(xa.max()), int(ya.max())], 'note': 'levý keř v popředí; levý chodník vede za ním'}

# ---------------------------------------------------------------- kontrolní archy (bílá, tmavá, barevná, skutečné pozadí)
def sheet(img: Image.Image, name: str, real: Image.Image):
    w, h = img.size; tiles = []
    for col in [(255, 255, 255), (24, 24, 28), (70, 120, 160)]:
        t = Image.new('RGBA', (w, h), col + (255,)); t.alpha_composite(img); tiles.append(t)
    r = real.convert('RGBA').resize((w, h)); r.alpha_composite(img); tiles.append(r)
    S2 = Image.new('RGB', (w * 4 + 30, h), (128, 128, 128))
    for i, t in enumerate(tiles): S2.paste(t.convert('RGB'), (i * (w + 10), 0))
    k = min(1, 2400 / S2.size[0]); S2.resize((int(S2.size[0] * k), int(S2.size[1] * k))).save(f'{OUT}/kontrola-{name}.png')
sheet(lamp, 'lampa', bg0.crop((1260, 380, 1460, 760)))
sheet(al.crop((1000, 0, W0, H0)), 'porost', bg0.crop((1000, 0, W0, H0)))
json.dump(meta, open(f'{OUT}/podklady.json', 'w'), indent=1, ensure_ascii=False)
print(json.dumps({k2: v for k2, v in meta.items()}, ensure_ascii=False)[:900])

# ---------------------------------------------------------------- odkrytá dlažba pod odhrnutým sněhem: textura z ostatních scén přebarvená do teplé šedé této scény
def dlazba(src: str, out: str, target=(146, 132, 122)):
    import numpy as np
    im = Image.open(src).convert('RGBA'); a = np.asarray(im).astype(np.float32)
    lum = a[..., :3] @ np.array([0.299, 0.587, 0.114], np.float32)
    d = lum - lum[a[..., 3] > 0].mean()
    rgb = np.clip(np.array(target, np.float32)[None, None, :] + d[..., None] * 0.9, 0, 255)
    Image.fromarray(np.dstack([rgb, a[..., 3:]]).astype(np.uint8), 'RGBA').save(out)
dlazba('grafika/ziva-pozadi/sprites/pavement.png', f'{OUT}/dlazba.png')
