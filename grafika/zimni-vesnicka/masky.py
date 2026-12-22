"""Masky hloubky z vyretušovaného pozadí (souřadnice scény 1440×1080; pozadí 1448×1086).
Každá maska = výřez pozadí s alfou jen tam, kde je předmět stojící před postavami za ním:
 - plot před žlutým domem (postavy ve dvorku za plotem mají nohy za laťkami),
 - pravá štítová stěna prostřední chalupy (cesta za ní mizí z obrazu – vzdálený vstup/výstup).
Spuštění: python3 -I grafika/zimni-vesnicka/masky.py (z kořene repozitáře)."""
import json, sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
D = os.path.dirname(os.path.abspath(__file__))
bg = Image.open(os.path.join(D, 'pozadi.png')).convert('RGB')
K = 1448 / 1440
def crop(x0, y0, x1, y1):
    b = (round(x0 * K), round(y0 * K), round(x1 * K), round(y1 * K))
    return bg.crop(b), b
out = {}
# 1) plot před žlutým domem: laťky (hnědé / tmavé obrysy) a jejich sněhové čepice
im, b = crop(1284, 535, 1440, 602)
a = np.asarray(im).astype(int); R, G, B = a[..., 0], a[..., 1], a[..., 2]
wood = ((R - B > 35) & (R > 60) & (R < 205)) | ((R + G + B) < 250)
m = Image.fromarray((wood * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))
# sněhové čepice: bílé pixely těsně nad dřevem (do 7 px)
w = np.asarray(m) > 0; cap = np.zeros_like(w)
for dy in range(1, 6): cap[:-dy] |= w[dy:]
white = (R > 215) & (G > 215) & (B > 215)
alpha = np.where(w | (cap & white), 255, 0).astype(np.uint8)
alpha[:, :] = np.where(np.arange(alpha.shape[0])[:, None] > alpha.shape[0] - 3, 0, alpha)  # spodní lem patou do sněhu
rgba = im.convert('RGBA'); rgba.putalpha(Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(0.6)))
rgba.save(os.path.join(D, 'maska-plot-zluty.png')); out['plot_zluty'] = {'x0': 1284, 'y1': 602, 'w': rgba.width, 'h': rgba.height}
# 2) štít prostřední chalupy (pravá strana): polygon střechy a zdi
im, b = crop(540, 330, 672, 506)
poly = [(612, 333), (636, 380), (668, 452), (668, 470), (658, 470), (658, 506), (540, 506), (540, 333)]
mk = Image.new('L', im.size, 0); ImageDraw.Draw(mk).polygon([((x - 540) * K, (y - 330) * K) for x, y in poly], fill=255)
rgba = im.convert('RGBA'); rgba.putalpha(mk.filter(ImageFilter.GaussianBlur(0.7)))
rgba.save(os.path.join(D, 'maska-chalupa-stit.png')); out['chalupa_stit'] = {'x0': 540, 'y1': 506, 'w': rgba.width, 'h': rgba.height}
json.dump(out, open(os.path.join(D, 'masky.json'), 'w'), indent=1)
print(out)
