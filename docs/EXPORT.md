# Export videa

Export kreslí každý snímek v cílovém rozlišení ze skutečné simulace (žádné vynechané snímky) a kóduje
ho FFmpegem. Video se dělí na **části** (výchozí 10–20 s) – každá má kontrolní bod (přesný stav
simulace) a vlastní soubor; přerušený export lze kdykoli navázat. Nakonec se části spojí bez
překódování a připojí se zvuk.

## Nastavení (dialog Export, `project.export`)

| Volba | Hodnoty | Poznámka |
|---|---|---|
| Formát souboru (`container`) | **MP4** (výchozí) / **MKV** | MKV (Matroska) zůstane čitelné i rozpracované; YouTube ho přijímá. Pro střih ve starších programech je bezpečnější MP4. |
| Kodér (`encoder`) | **automaticky** / procesor / jen grafická karta | Automaticky zkusí NVIDIA NVENC, Intel Quick Sync, AMD AMF, Apple VideoToolbox (zkušebním zakódováním – kodér musí opravdu fungovat), jinak libx264 / libx265. Zvolený kodér se ukáže ve výsledku exportu. |
| Barevná hloubka (`bitDepth`) | 8 bitů – H.264 / **10 bitů – HEVC Main10** | 10 bitů potlačí pruhy v plynulých přechodech (modrá hodina, opar, záře). V MP4 se značkou `hvc1` (přehraje i Apple). |
| Souběžně kreslit částí (`workers`) | 0 = podle jader (jádra − 1, max. 8), 1 = postupně, N | Části se kreslí současně, každá do vlastního FFmpeg. Výsledek je pixel po pixelu stejný jako při postupném exportu. |
| Kreslení snímků (`raster`, jen aplikace) | **procesor** / grafická karta (experimentální) | Procesor: softwarové plátno Canvas 2D (ověřené, výchozí). Grafická karta: plátno se kreslí přes GPU (Skia) – zrychlí hlavně rozmazání (stíny, mlha, opar), přechody a 4K; po každém snímku se jednou přečtou pixely. Výsledek se může nepatrně lišit ve vyhlazení hran; při změně volby se rozpracované části nepřevezmou. Export z příkazové řádky kreslí vždy na procesoru. |

Změna kontejneru nebo počtu vláken nezneplatní hotové části (navázání funguje dál); změna kodéru,
hloubky, kvality nebo projektu ano.

## Jak funguje souběžný export

1. **Průchod simulací** (bez kreslení, desítky × rychlejší): uloží kontrolní bod na začátek každé
   nehotové části.
2. **Kreslíři** – v aplikaci Web Workery s `OffscreenCanvas`, v příkazové řádce vlákna Node
   (`worker_threads`, Skia) – si berou nehotové části. Každý obnoví simulaci a začne **20 snímků před**
   začátkem části (předběh, snímky zahodí): kresba postav si drží plynulé dobíhání pózy, které po obnovení
   začíná od nuly; po předběhu je obraz shodný s nepřerušeným exportem.
3. Snímky jdou bez kopírování do hlavního vlákna a odtud do FFmpeg dané části (vždy nejvýš jeden snímek
   v letu na kreslíře – omezená paměť).
4. Spojení částí (MP4 s `+faststart`, nebo Matroska) a zvuk.

Ověřeno (Zasněžená ulice, 12 s, 4 části, 960×540): postupně a souběžně (4 vlákna) **shodných všech
360 snímků** (porovnání pixel po pixelu); koncový stav simulace shodný. Na 4jádrovém kontejneru
36 s → 25 s (FFmpeg a kreslení se dělí o stejná jádra); na počítači s více jádry je zrychlení větší.

Při ladění se našla a opravila starší chyba: po navázání exportu z kontrolního bodu se několik
snímků lišilo (sdílené pomocné plátno oken útulnosti – kresba závisela na předchozích snímcích).

## Příkazová řádka

```bash
npm run export:cli -- demo/Zasnezena-ulice.zscena --out video.mkv --container mkv --res 3840x2160 --duration 3600 --10bit --workers 0 --encoder auto
```

Další volby: `--chunk S`, `--crf N`, `--preset medium`, `--no-audio`, `--png` (sekvence PNG pro kontrolu),
`--stop-after-chunks N` (test navázání; vynutí postupný export).

## Omezení

* Přibalený FFmpeg pro Linux (johnvansickle) kodéry grafické karty nemá – na Linuxu se kóduje
  procesorem, pokud nenastavíte vlastní FFmpeg (`ZIMNI_SCENA_FFMPEG`). Verze pro Windows / macOS je
  obvykle mají; o skutečném použití rozhoduje zkušební zakódování.
* Kreslení ve výchozím nastavení běží na procesoru (Canvas 2D s čtením pixelů); grafická karta urychlí kódování a – s volbou „Kreslení snímků: grafická karta“ – i kreslení (jen aplikace).
* Export v prohlížeči (webová verze) kóduje přes WebCodecs postupně, jen MP4. V Chrome / Edge se video
  zapisuje průběžně do souboru zvoleného tlačítkem „Zvolit…“ (File System Access) – paměť nezávisí na délce
  videa. Jinde (nebo bez zvoleného souboru) se drží v paměti a stáhne na konci; u dlouhých videí to jsou
  gigabajty RAM najednou.

## Aplikace: rychlá cesta přes kodér grafické karty (WebCodecs)
Při kodéru „automaticky“ / „jen grafická karta“ a 8 bitech (ne PNG) aplikace kóduje stejně jako prohlížeč:
vlákna kreslí každý N-tý snímek a snímky jdou z plátna rovnou do kodéru karty přes WebCodecs
(`prefer-hardware`, H.264 – NVENC / Quick Sync / AMF / VideoToolbox). Do hlavního procesu putují jen hotová
zakódovaná data. Každá část plánu (délka části s checkpointem, výchozí 60 s) je samostatný MP4 začínající
klíčovým snímkem v `<výstup>.casti/` s manifestem (stejná složka a formát jako u FFmpeg; manifest navíc
nese kodér – části různých kodérů se nemíchají). Dokončení je spojí bez překódování a doplní zvuk a kontejner
(MP4 s indexem na začátku / MKV). Dřívější cesta posílala na každý snímek 8 MB (4K: 33 MB)
surových pixelů mezi procesy a převáděla barvy v FFmpeg – to byl hlavní důvod, proč byla aplikace pomalejší
než prohlížeč. Po pádu nebo zrušení se export se stejným nastavením naváže: hotové části se převezmou,
vlákna jen dokrokují simulaci k první nehotové části (ztratí se nejvýš rozpracovaná část). Když karta H.264 přes WebCodecs neumí, nebo je
zvolen procesor / 10 bitů, použije se FFmpeg po částech (s navazováním) jako dřív.

## Export ve webové verzi (prohlížeč)
- **Souběžně kreslit snímků**: N kreslících vláken (Web Worker); vlákno k kreslí snímky k, k+N, … a hlavní
  vlákno je v pořadí předává kodéru (WebCodecs). Simulaci si každé vlákno krokuje samo (je levná proti kreslení).
  Výsledek je vizuálně shodný s postupným exportem (PSNR > 50 dB), ne bit po bitu – pružné „dobíhání“ bambulí
  a ocasů se při kreslení každého N-tého snímku počítá s větším krokem.
- **Kreslení snímků**: procesor (softwarové plátno v každém vlákně) / grafická karta (plátna na GPU, snímky jdou
  ke kodéru jako ImageBitmap bez kopírování).
- **Kodek**: nejdřív se zkouší kodér na grafické kartě (`hardwareAcceleration: prefer-hardware`), pak procesor;
  výsledek exportu ukáže „– grafická karta“ / „– procesor“. **AV1 kóduje grafická karta jen u RTX 40xx** (a novějších
  Intel / AMD); na RTX 20xx / 30xx běží AV1 na procesoru a bývá nejpomalejší částí exportu – pro rychlost zvolte H.264 (NVENC).
