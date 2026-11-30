"""Převod SVG modelů ptáků a krmítek (grafika/ptaci) na datový modul src/core/birds/birdModels.ts.
Každý model: díly (id, pivot, skrytý, cesty: d, výplň, obrys, tloušťka). Spouštět: python3 -I scripts/convert-bird-svg.py
"""
import json, os, re, sys, xml.etree.ElementTree as ET
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'grafika', 'ptaci')
NS = '{http://www.w3.org/2000/svg}'

def shapes(el):
    out = []
    for c in el.iter():
        tag = c.tag.replace(NS, '')
        if tag == 'path': d = c.get('d')
        elif tag == 'circle':
            cx, cy, r = float(c.get('cx')), float(c.get('cy')), float(c.get('r'))
            d = f'M{cx - r} {cy} a{r} {r} 0 1 0 {2 * r} 0 a{r} {r} 0 1 0 {-2 * r} 0Z'
        elif tag == 'ellipse':
            cx, cy, rx, ry = float(c.get('cx')), float(c.get('cy')), float(c.get('rx')), float(c.get('ry'))
            d = f'M{cx - rx} {cy} a{rx} {ry} 0 1 0 {2 * rx} 0 a{rx} {ry} 0 1 0 {-2 * rx} 0Z'
        elif tag == 'rect':
            x, y, w, h = (float(c.get(k, 0)) for k in ('x', 'y', 'width', 'height'))
            d = f'M{x} {y}h{w}v{h}h{-w}Z'
        else: continue
        out.append({'d': d, 'fill': c.get('fill', '#000'), 'stroke': c.get('stroke'), 'sw': float(c.get('stroke-width', 0) or 0), 'lc': c.get('stroke-linecap')})
    return out

def bbox(parts):
    xs, ys = [], []
    for p in parts:
        if p['id'] not in ('body', 'head', 'tail', 'wing_near', 'wing_far', 'body_extra'): continue
        for q in p['paths']:
            toks = re.findall(r'[A-Za-z]|-?[0-9]*\.?[0-9]+', q['d']); cmd = None; nums = []
            for t in toks:
                if t.isalpha(): cmd = t; continue
                if cmd and cmd.isupper() and cmd not in ('A', 'H', 'V'): nums.append(float(t))
            for i in range(0, len(nums) - 1, 2): xs.append(nums[i]); ys.append(nums[i + 1])
    return [min(xs), min(ys), max(xs), max(ys)] if xs else [0, 0, 160, 120]

def model(path):
    root = ET.parse(path).getroot()
    vb = [float(v) for v in root.get('viewBox').split()]
    parts = []
    for el in root:
        tag = el.tag.replace(NS, '')
        if tag == 'title': continue
        if tag == 'g':
            pv = el.get('data-pivot'); parts.append({'id': el.get('id'), 'pivot': [float(v) for v in pv.split()] if pv else None, 'hidden': el.get('display') == 'none', 'paths': shapes(el)})
        else:  # samostatný tvar mezi skupinami (např. pruh koňadry) – patří k tělu
            parts.append({'id': 'body_extra', 'pivot': None, 'hidden': False, 'paths': shapes(el)})
    return {'vb': vb, 'parts': parts, 'bbox': bbox(parts)}

species = json.load(open(os.path.join(SRC, 'druhy.json'), encoding='utf-8'))
feeders = json.load(open(os.path.join(SRC, 'krmitka', 'typy.json'), encoding='utf-8'))
models = {}
for s in species:
    for m in s['models']: models[os.path.basename(m).replace('.svg', '')] = model(os.path.join(SRC, m))
for f in feeders: models['feeder_' + f['id']] = model(os.path.join(SRC, f['model']))
out = os.path.join(ROOT, 'src', 'core', 'birds', 'birdModels.ts')
with open(out, 'w', encoding='utf-8') as fh:
    fh.write('/* Vygenerováno skriptem scripts/convert-bird-svg.py z grafika/ptaci – needitovat ručně. */\n')
    fh.write('export interface ModelPath { d: string; fill: string; stroke?: string | null; sw: number; lc?: string | null }\n')
    fh.write('export interface ModelPart { id: string; pivot: [number, number] | null; hidden: boolean; paths: ModelPath[] }\n')
    fh.write('export interface BirdModel { vb: number[]; parts: ModelPart[]; /** obrys bez nohou (x0, y0, x1, y1) – délka zobák–ocas */ bbox: number[] }\n')
    fh.write('export const BIRD_MODELS: Record<string, BirdModel> = ' + json.dumps(models, ensure_ascii=False) + ';\n')
    fh.write('export const SPECIES_DATA = ' + json.dumps(species, ensure_ascii=False) + ' as const;\n')
    fh.write('export const FEEDER_DATA = ' + json.dumps(feeders, ensure_ascii=False) + ' as const;\n')
print('ok', len(models), 'modelů →', out)
