# Živá zimní vesnička (etapa 1 + P0)

Zadání: `grafika/zimni-vesnicka/zadani/` (CLAUDE_PROMPT.md a přílohy z balíčku v2, beze změny).
Scéna: `demo/Zimni-vesnicka.zscena`, generátor `scripts/generate-vesnicka-demo.ts`
(`npx tsx scripts/generate-vesnicka-demo.ts`). V menu **Scény → Živá zimní vesnička**.

## Co je hotové

| Oblast | Stav | Jak |
|---|---|---|
| Formát 4:3 | hotovo | scéna 1440 × 1080, pozadí 1448 × 1086 zmenšené 0,9945× (bez deformace a ořezu); export 1440 × 1080 nebo 2880 × 2160 (nové volby rozlišení, nabízejí se jen u scény 4:3) |
| Retuš pozadí | hotovo | `grafika/zimni-vesnicka/retus.py`: 5 namalovaných postav a sáňky odstraněny (inpainting + zrno papíru); originál `pozadi-original.png` |
| Měřítko | hotovo | lineární fit 5 výškových kotev zadání → `depth` yFar 420 / 0,206, yNear 1080 / 1,920; odchylka kotev ≤ 6 px |
| Masky hloubky | hotovo | `masky.py`: plot žlutého domu (nohy postav ve dvorku jsou za laťkami), pravý štít prostřední chalupy |
| Skrytý vstup | hotovo | nový příznak trasy `NavNode.hidden`: postava se objeví / zmizí přímo v uzlu za maskou (konec cesty za štítem) – žádné zjevení v záběru |
| Trasy | hotovo | cesta esem (podle kolejí v malbě), stezka popředím, dvorek levé chalupy, spojka přes dětskou plochu, dveře a dvorek žlutého domu |
| Rekvizity | hotovo | strom, lampa, smrk, lavička, plot podle kotev zadání (ořez na neprůhledný obsah, `podklady.json`) |
| Domácnosti | částečně | stálé pojmenované postavy domácností A (levá chalupa) a D (žlutý dům) s rolemi; plný plánovač domácností (utility AI, zásoby, rozvrh) **není** – viz níže |
| A01 odhrnování | hotovo (převzato) | `clearings` – pás před levou chalupou, hromada u plotu |
| A02 nošení dříví | **nové** | epizoda `wood` (`src/core/sim/ep/wood.ts`): dveřmi / zpoza domu k hranici, 3 předklony, náruč polen, pomalejší chůze, dveře; hranice je trvalý stav (ubývá po polenech, +1 poleno / 20 s); kolemjdoucí mohou nést dříví (typ složení davu „S náručí dříví“) |
| Dětská hra | hotovo (převzato) | zóny sněhulák, koulovačka (i s dospělým), sněhový anděl |
| Pozdravy sousedů | hotovo (převzato) | stávající sociální interakce (pozdrav, „jde naproti“) |
| Pes a ptáci | hotovo (převzato) | František se psem; ptáci na komínech, plotech, stromě, lampě, krmítko u dětské plochy |
| Kůň se saněmi | hotovo (převzato) | cesta esem zpoza štítu (maska) dolů a doprava za smrk |
| Dobové oblečení | **nové** | `scene.period: 'village1930'` → `VILLAGE_OUTFITS` (vlněné kabáty, kazajky, dlouhé sukně, šátky, placaté čepice); nové pokrývky `kerchief` (šátek pod bradou) a `cap` |
| Živost | hotovo (převzato) | hlídač živosti spouští činnosti po tichu (docs/ZIVOST_SCENY.md) |
| Galerie aktivit | hotovo | V02 Nošení dříví (sandbox) |

## Mapa znovupoužití

Žádná činnost není implementovaná duplicitně: odhrnování (clearing), sněhulák, koulovačka, anděl,
pozdravy, pes, ptáci, saně, živost, dav a složení rekvizit jsou stávající moduly s novou konfigurací.
Nové: epizoda `wood` (nad režisérem epizod), typ rekvizity `wood`, dobové outfity a pokrývky,
`NavNode.hidden`, rozlišení 4:3.

## Konfigurace (generátor `VILLAGE`)

- `depth` – měřítko; `road`, `front`, `yard`, `link`, `doorYard` – trasy (px scény).
- `props` – rekvizity (x, y paty, výška v px). `woodD`, `woodA` – hranice dříví.
- Epizody `ep_drivi_d` (Anna, dveře žlutého domu) a `ep_drivi_a` (Tonda, zpoza levé chalupy): `interval` pauza mezi náručemi.
- `crowd.mix.wood` – podíl kolemjdoucích s náručí dříví (ostatní scény 0).
- Vypnutí kterékoli části: smazat / vypnout epizodu, zónu, `clearings`, `horseSleigh.enabled`, `birds.enabled`.

## Editor

Scéna se otevírá v běžném editoru: trasy (nástroj Trasa; skrytý vstup je uzel `r0`), zóny činností,
objekty (masky jsou běžné objekty – posun nebo smazání), panel Činnosti (dříví, saně, odhrnování),
složení davu (nový typ „S náručí dříví“). Export: Export videa… → rozlišení 1440 × 1080 (4:3).

## Ověření

- `tests/vesnicka.test.ts`: export 4:3; 5 min simulace – nikdo na střechách ani ve zdech, objevení /
  zmizení jen mimo obraz, ve dveřích nebo za štítem, dříví donesené aspoň 2×, úklid proběhne;
  determinismus po 2 min; dobové oblečení bez moderních bund.
- 60 min simulace (měřeno): 72,6 s výpočtu (20 ms na sekundu simulace); viditelných lidí 6–10
  po 92 % času (max 12, cíl zadání 6–10, max 14); 79 náruček dříví za hodinu (před úpravou tempa –
  teď pauzy 140–320 s), saně 5×.
- Kreslení (bench-render, 90 snímků od 60 s, 1440 × 1080, bez kódování): průměr 63,6 ms/snímek,
  medián 60,8, p95 78,6 ms → 1 minuta videa ≈ 1,9 min v jednom vlákně (paralelní export dělí čas
  počtem kreslířů). Srovnání „před“ pro tuto scénu neexistuje (je nová); ostatní scény nové funkce
  nezapínají (dobové oblečení, dříví a skryté vstupy jsou volby scény).

## Chybí (další etapy / podklady)

- **Plánovač domácností** (28 obyvatel, utility AI 4–10 Hz, zásoby dřeva/vody/jídla, rozvrh dne,
  host-pošťák) – P0 zatím pokrývají stálé postavy s rolemi a stávající režisér.
- P1/P2 činnosti (štípání, zametání zápraží, voda ze studny, slepice, kočka, R01–R13) – nezapnuté.
- Kouř z komínů je namalovaný (statický); animovaný kouř by vyžadoval retuš namalovaných dýmů.
- Dveře jsou jen u žlutého domu (jediné dveře v malbě); levá chalupa má vstup mimo obraz.
- Chybějící podklady: interiér za dveřmi (otvor je teď teplá výplň), varianty dveří, hranice
  dříví v malbě (teď vektorová), studna, kurník, sáňky pro svah Z10, návrh kompozice 16:9.
