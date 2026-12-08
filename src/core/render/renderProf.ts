/**
 * Volitelné měření kreslení po sekcích (benchmark `scripts/bench-render.ts --prof`). Vypnuto = nulová režie
 * (jen kontrola příznaku). Zapnuto: po každé sekci se vynutí vykreslení pixelů (Skia kreslí odloženě), aby
 * se čas připsal sekci, která ho způsobila – celkový čas je pak vyšší než bez měření.
 */
export const renderProf = { on: false, totals: {} as Record<string, number>, counts: {} as Record<string, number>, flush: null as null | ((ctx: unknown) => void) };

export function profSec<T>(ctx: unknown, name: string, fn: () => T): T {
  if (!renderProf.on) return fn();
  const t0 = performance.now();
  const r = fn();
  (renderProf.flush ?? ((c: unknown) => (c as CanvasRenderingContext2D).getImageData(0, 0, 1, 1)))(ctx);
  renderProf.totals[name] = (renderProf.totals[name] ?? 0) + performance.now() - t0;
  renderProf.counts[name] = (renderProf.counts[name] ?? 0) + 1;
  return r;
}

/**
 * Diagnostika: vypnutí skupiny prvků pro měření podílu na čase (`scripts/bench-browser/run.ts --ab`, nastavuje
 * `globalThis.__ABL`, např. "X:odrazy,X:mlha"). Bez nastavení jen kontrola chybějící hodnoty.
 */
export function abl(name: string): boolean { return !!(globalThis as { __ABL?: string }).__ABL?.includes(name); }

let cur: string | null = null, t0 = 0;
/** Značka sekce: čas od předchozí značky (vč. vykreslení pixelů) připíše předchozí sekci. */
export function pmark(ctx: unknown, name: string | null): void {
  if (!renderProf.on) return;
  (renderProf.flush ?? ((c: unknown) => (c as CanvasRenderingContext2D).getImageData(0, 0, 1, 1)))(ctx);
  const now = performance.now();
  if (cur) { renderProf.totals[cur] = (renderProf.totals[cur] ?? 0) + now - t0; renderProf.counts[cur] = (renderProf.counts[cur] ?? 0) + 1; }
  cur = name; t0 = now;
}
/** Kategorie položky světové vrstvy podle pořadového klíče (pro měření). */
export function itemCat(tie: number, nAgents: number): string {
  if (tie >= 10000 && tie < 10000 + nAgents) return 'postavy';
  if (tie >= 9960 && tie < 9980) return 'ptáci';
  if (tie >= -50 && tie < -40) return 'mlha (vrstvy)';
  if (tie === 13100) return 'kůň se saněmi';
  if (tie === 12500 || tie === 12501 || tie === 9990) return 'sáně / boby';
  if (tie >= 12800 && tie < 12900) return 'auta';
  if (tie === 13000) return 'traktor';
  if (tie >= 15000 && tie < 15500) return 'sněhuláci, koule';
  if (tie === 20000) return 'rekvizity';
  return 'ostatní položky';
}
