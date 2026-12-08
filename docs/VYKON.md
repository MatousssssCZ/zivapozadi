# Výkon exportu – měření a zjištění

## Jak měřit

Benchmark po fázích (stejná simulace, renderer a enkodér jako export):

```bash
npx tsx scripts/bench-render.ts Pastelove-kluziste --frames 90 --start 20 --encode cpu
```

- fáze na snímek: `sim` (posun simulace), `draw` (kreslení), `raster` (dokreslení pixelů), `readback`
  (čtení snímku), `encode` (předání enkodéru); dále propustnost, paměť (RSS, heap), GC a zpomalování
  v čase (2. polovina / 1. polovina)
- `--encode none` vynechá enkodér, `--json out.json` uloží výsledky, `--diag` vypíná skupiny prvků
  (podíl na čase), `--prof` rozpad kreslení na sekce (měření samo přidává režii, u malých častých sekcí
  výrazně – podíl ověřujte vypnutím prvku, ne jen rozpadem)
- stroj s proměnlivým výkonem (sdílený virtuál): opakujte běhy a porovnávejte střídavě A/B/A/B

Obrazová kontrola (stejné scény, časy a seed → porovnání pixelů s referencí):

```bash
npx tsx scripts/frame-diff.ts --uloz /tmp/ref    # reference před změnou
npx tsx scripts/frame-diff.ts /tmp/ref           # po změně: max. rozdíl, průměr, podíl > 8 úrovní, PSNR
npx tsx scripts/perf-check.ts                    # stávající kontrola (Liberec, Radnice, otisky stavu)
```

Skutečný export (souběžně, s pamětí a rychlostí v průběhu):

```bash
npm run export:cli -- demo/Pastelove-kluziste.zscena --out /tmp/x.mp4 --res 1920x1080 --duration 10 --no-audio --encoder cpu
```

## Zjištění (prosinec 2026, 4 jádra Xeon 2,3 GHz, bez GPU, Node + Skia na procesoru)

- Kreslení je ~90 % času snímku; simulace ~6 ms, čtení snímku ~3 ms, předání enkodéru ~9 ms.
- Nejdražší je kreslení vektorových postav (cesty + rasterizace, ~85 ms ze ~180 ms), odrazy postav
  na ledě (postavy se kreslí podruhé, ~25–40 ms), mlha (~30 ms). Měkké stíny jen ~3 ms.
- `drawImage(plátno)` stojí úměrně velikosti celého zdrojového plátna → dočasné plochy postav jsou po
  velikostních třídách (`roiCanvas` v `sceneRenderer.ts`).
- Kreslící vlákno exportu z příkazové řádky muselo jednou za snímek pustit smyčku událostí, jinak
  finalizery napi neuvolnily buffery snímků (únik ~9 MB/snímek 1080p).
- Souběžný export po částech: výchozí část 60 s ⇒ kratší video kreslilo jediné vlákno. `planForWorkers`
  rozdělí práci nejméně na počet vláken.
