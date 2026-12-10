# Vánoční město – historická 3D tramvaj linky 3

Scéna podle předávacího balíčku `grafika/vanocni-mesto/originaly/` (originály beze změn).
V aplikaci: úvodní menu → Scény → **Vánoční město** (web i desktop; klíč `?scena=mesto`).

## Spuštění a export

```bash
npx tsx scripts/generate-vanocni-mesto.ts            # vygeneruje demo/Vanocni-mesto.zscena
npx tsx scripts/tram3d-check.ts                      # model, GLB, 3 náhledy, počty trojúhelníků
npx tsx scripts/vanocni-mesto-check.ts --do 3600     # průběh tramvají, sněhulák, otisk stavu, paměť
npx tsx scripts/vanocni-mesto-klip.ts --od 112 --delka 30 --out klip.mp4   # klip + měření fází
npm run export:cli -- demo/Vanocni-mesto.zscena --out video.mp4 --duration 900   # běžný export
```

## Podklady (P0)
- `scripts/process-vanocni-mesto.py` → `grafika/vanocni-mesto/pracovni/`: pozadí 1920×1080 z `background_master.png`
  (je závazné), opravená lampa (odstraněný halo/obdélník, okraje doplněné z jádra) a pravý porost (odstraněný
  závoj, červené lemy, zarovnaný na kmen v pozadí). Kontrolní listy na bílém / tmavém / barevném / skutečném pozadí:
  `kontrola-lampa.png`, `kontrola-porost.png`.
- Kalibrace kamery: horizont y = 225 (master px), výška kamery 13,34 m, FOV 50°, rozchod 1 m.
  Koleje (`pracovni/koleje.json`) jsou sledované v obraze, převedené do světa, vyhlazené a převzorkované po 2 m;
  chyba promítnutí ≤ 3,7 px.

## Tramvaj (P1)
- Vlastní softwarový z-buffer rasterizér (`src/core/r3d/raster.ts`, supersampling, sklo zvlášť, zimní soumrak + opar),
  model `src/core/r3d/tramModel.ts`, export GLB `src/core/r3d/glb.ts`.
- Výstupy v `grafika/vanocni-mesto/tramvaj/`: `tramvaj.glb` (703 kB), `nahled-predni-34.png`, `nahled-zadni-34.png`,
  `nahled-bok-dvere.png`, `nahled-ve-scene.png`, `tramvaj-info.json`.
- **17 366 trojúhelníků** (vzdálená LOD 14 342) – pod cílem 20–50 tis. z balíčku. Podvozek s pružnicemi, koly s okolky
  a paprsky, dvoukřídlé dveře na obou stranách, interiér s lavicemi, cestujícími a řidičem, lyrový sběrač, sníh na střeše,
  číslo linky 3.
- Uzly pro animaci: `Wheel_FL/FR/RL/RR`, `Door_{Left,Right}_{Front,Rear}_{A,B}`, `Collector`, `Headlamp`, `TailLights`.

## Provoz a integrace (P2)
- `src/core/sim/tram3d.ts`: linka 3 jede po pravé koleji ze vzdálenosti k divákovi, zastaví u chodníku vpravo
  (pobyt 15–25 s, dveře 1,9 s, výstup 1–3, nástup 0–3), pak odjede dolů ze záběru. Protisměr `linka3z` po levé koleji
  jen projíždí. Interval 100–160 s, resp. 90–150 s (na přání uživatele častěji než 180–300 / 240–420 s
  v balíčku; první vozy v 20. a 50. s); rychlost 2,5–4,5 m/s, zrychlení 0,42 / brzdění 0,45 m/s²;
  nejvýš 2 vozy naráz.
- **Rozhodnutí o směru:** podle balíčku stojí zastávka u pravého chodníku a vůz přijíždí shora – to znamená jízdu
  vlevo (levostranný provoz). Ponecháno doslova podle zadání; prohození kolejí je jedna změna v generátoru (`track`).
- Přechod F: vůz, který už nezastaví, přechod „drží“ (chodci čekají se stavem „Čeká u přechodu“); je-li na přechodu
  chodec, vůz zastaví 1,5 m před ním. Stojící vůz na zastávce přechod nedrží – drží ho až při rozjezdu.
- Vykreslení: model se rasterizuje do RGBA + hloubky a rozřeže se podle hloubkových klíčů ostatních prvků scény
  (lampy, postavy, porost), takže zakrývání člověk/tramvaj/lampa je po pixelech. Levé stromy nad horizontem zakrývají
  vzdálené vozy i postavy (polygon, Z > 112 m). Troleje a stožáry se kreslí 2D projekcí stejné kamery;
  nejbližší stožár stojí mimo záběr.
- Cestující nastupují a vystupují dveřmi (ořez rámem dveří, schod 0,44 m, podlaha 0,82 m). Nastupující tvoří frontu:
  další jde ke dveřím, už když předchozí stoupá po schůdku, a čeká před nimi; stoupání 0,75× rychlosti chůze.
- Nástup bez „zmizení“: dveře zastávky jsou na straně odvrácené od kamery, takže ořez rámem dveří schovával
  chodce na schodu ~6 s před koncem nástupu. Ořez rámem se teď použije jen pro dveře natočené ke kameře;
  jinak chodce zakryje sama karoserie po pixelech (hloubka). Nastoupený cestující se pak objeví jako stojící
  postava na plošině u předních dveří (`PaxL/R_1..4` v modelu, viditelné podle `boardedIn`); vystupující naopak
  na plošině stojí, dokud nevystoupí.

## Méně stání, plynulejší sněhulák
- Na zastávku jdou lidé až když zastavující vůz přijede do 40 s (dřív i minuty předem → dlouhé stání).
- Druhý z dvojice vejde do pekárny hned za vůdcem (dřív stál venku u dveří 25–70 s).
- Sněhulák: krátké přesuny u stavby (koš s ozdobami, koule, spoj) vedou přímo, ne objížďkou přes uzly trasy
  (dřív 9–12 m a 15 s na jednu ozdobu); nošení koule rychleji (rodič 0,65×, dítě 0,85× chůze). Stavba je
  hotová asi o 1,5 min dřív.
- Postava zaseknutá o roh pevné překážky ji obejde přes volný roh (v Liberci dřív stál chodec u levého
  okraje i 7 min). Chůze k lavičce bez trasy už není 0,3× rychlosti.

## Uložená kopie ve webové verzi
- Webová verze si scénu při prvním otevření uloží do prohlížeče a dál otevírá tuto kopii. Scéna má `demoRev`;
  když je přibalená revize novější, kopie při otevření převezme trasy, tramvaje, neprůchozí vozovku, úklid,
  návštěvy obchodu a doplní nové objekty a postavy (`refreshDemoRev`). Vzhled postav a další úpravy zůstanou.
  Při každé změně tras, provozu nebo vrstev v generátoru je potřeba `demoRev` zvýšit.

## Tramvaje v editoru
- Panel Činnosti → **Tramvaje (n/m linek)**: provoz (nejvýš vozů naráz, rozjezd, brzdění) a pro každou linku
  „Jezdí“, první příjezd, interval od–do, rychlost od–do; u zastavující linky i pobyt, počty vystupujících
  a nastupujících a tlačítko „Přijet teď“. Ve scéně se zvýrazní koleje, zastávka, přechod, místa čekání
  a neprůchozí vozovka.

## Chodci jen po chodníku
- Uzly trasy podél pravého chodníku (s0–s2, f0) posunuté z vozovky na chodník.
- Scéna má `maxWalkSlopeDeg: 90` – klikatění do svahu vytlačovalo chodce z úzkého chodníku do kolejí.
- Po výstupu z tramvaje, při dlouhém čekání a při odchodu se navigační kotva postavy přepočítá na nejbližší uzel
  (ne portál, ne přechod), aby trasa nevedla přes silnici z místa, kde postava byla dřív (`reanchor`).
- Body trasy na přechodu se nepřeskakují, ani když chodec čeká > 3 s (jinak po čekání přecházel šikmo).
- Projekt má `noWalk` – polygony vozovky mezi obrubníky (nad a pod přechodem). Pro davový solver jsou to měkké
  překážky: neplatí jen pro nastupující/vystupující. Doprovod se místo boku vedoucího zařadí za něj, pokud by
  bok padl do vozovky.
- Trasa pravého chodníku vede středem chodníku (dřív po obrubníku); levá trasa pod keři vedla po silnici –
  přesměrována parkem (`l1`) a přechod prodloužen k levému obrubníku (`f4`).
- Levý keř v popředí (`porost-levy.png`, dodaný podklad `originaly/foreground_left.png`) je přední vrstva jako
  pravý porost. Za ním vede levý chodník dolů (`k0`–`k3`, ≈ 1,1 m od obrubníku, odchod dolním okrajem); chodci jsou
  za keřem schovaní, nad nižšími větvemi jim vykukují hlavy. Za 30 min ho projde 49× (postava × minuta).
- Ověřeno: za 30 min simulace je chodec na vozovce mimo přechod **0 s** (dřív 1,5 s; kontrola obrubníkovými
  polygony, ne pásem kolejí).

## Život scény (P3)
- 14 návštěvníků (2 dvojice, pes kolie), 2 děti s rodiči, 2 senioři, pekař – ve výhledu běžně 12–16 postav (limit 24).
- Pekař: odhrnuje sníh **lopatou** před pekárnou (modul `clearing` – hromada sněhu, odkrytá dlažba přebarvená do
  teplé šedé). Vychází a vrací se **dveřmi pekárny** (`viaDoor`), poprvé ve 150. s, pak každých 8–15 min.
- Sněhulák: zóna na náměstí, **jednou za běh** (`maxBuilds: 1`), nejdřív od času `notBefore` (6.–18. min podle
  seedu; se seedem demo 16. min začátek, 25,6 min hotovo) a pak stojí do konce.
- Návštěva pekárny (`shopVisit`): část odchodů míří do dveří pekárny, postava uvnitř zůstane 25–70 s a vyjde
  **týmiž dveřmi** se sáčkem pečiva. Za 20 min simulace 14 návštěv, pobyt 25,1–66,8 s, každý vstup má svůj výstup.
  Postavy v obchodě nevybírá výstup z tramvaje ani setkání přátel.
- Prohlížení vánočního stromu, setkání známých, čekání na tramvaj.

## Naměřeno (tento kontejner, 4 jádra, 1 vlákno renderu, 1920×1080)
| | ms / snímek |
|---|---|
| simulace | 1,9 |
| 2D vykreslení (bez 3D) | 57,9 |
| 3D tramvaj | 26,2 (průměr 30 s klipu s vozem v záběru; jednotlivé snímky 36–130 ms) |
| čtení pixelů | 55,5 |
| čekání na kódování (x264 medium, souběžně) | 7,6 |
| **celkem** | **149,2** → 4,5× delší než reálný čas |

- Simulace 60 min: 75 s (bez vykreslování), 26 jízd tramvají, halda 51 MB na konci (20 min: 62 MB) – neroste.
- Determinismus: dva běhy po 1200 s se stejným seedem mají stejný otisk stavu (poloha všech postav + stav tramvají; ověřeno znovu po přidání návštěv pekárny); jiný seed dá jiný průběh.
- perf-check ostatních scén: liší se – záměrně, kvůli opravě kolena níže (kostra je společná všem scénám a polohy
  pat a rukou se ukládají do stavu simulace, takže se průběh časem rozejde). Bez změny kostry „Vše shodné“.
  Referenci `.perf-ref` je potřeba uložit znovu (`npx tsx scripts/perf-check.ts --uloz`).

## Oprava „uskakujícího“ kolena (všechny scény)
- Příčina: zadní noha při odrazu drží pánev níž (u sledovaného dítěte o 9 jednotek kostry) a po odlepení ji pustila během ~3
  snímků; pánev vyskočila a koleno téměř natažené nohy (kde se jeho poloha mění nejprudčeji) s ní.
- Oprava v `skeleton.ts`: předání ve švihu trvá 50 % švihu místo 30 %; pánev se k natažené noze dotahuje měkce
  (nad 97 % délky se vzdálenost kyčel–kotník k 99,5 % blíží plynule, koleno zůstane nepatrně pokrčené); přenos
  roviny nohy se počítá i při zastavování. Kosti i opřená chodidla zůstávají přesné (testy chůze procházejí).
- Naměřeno (Vánoční město, stejný seed, čas 30–210 s, 30 fps, skok = druhá diference kolena > 0,12 délky stehna×2
  a > 2,5× kotník): 515 → 196; velké skoky (> 0,2): 55 → 16. Zbytek jsou menší cuknutí hlavně u dětí.
- Vedlejší účinek: test Liberce „koulovačka samotných dětí do 15 min“ selhává – kvůli rozběhnutí průběhu nastane
  až ve 29. min (dřív těsně před 15. min).

## Známé limity / nesplněno
- Vzácné příběhy (1× za 4–8 min, odstup 15 min), očichávání psa a cílená setkání u stromu nejsou zvlášť nastavené.
- Model má 17 tis. trojúhelníků (cíl 20–50 tis.).
- Klipy: 30 s (`grafika/vanocni-mesto/nahled/mesto-30s.mp4`) a 3 min (mimo repozitář, příliš velký); 15 min a 60 min nevyrenderovány (při 4,7× reálného času ≈ 70 min a 4,7 h).
- Postavy na plošině mají pevné barvy kabátů, ne barvu skutečně nastoupivšího chodce.
- Celá tramvaj se rasterizuje na CPU při každé změně polohy; stojící vůz se kešuje.
