# Scéna „Zasněžená ulice – modrý podvečer“

Řada domů v nostalgickém malovaném stylu, modrý podvečer, teplá okna. Klidná ulice s dvoupruhovou silnicí, parkováním po obou stranách, předním chodníkem a dětskou plochou vpravo dole. Vozidla jsou 3D modely, lidé stávající vektorové postavy.

**Spuštění:** v aplikaci **Demo: ulice** (nebo v nabídce scén). Scénu znovu vytvoříte takto:
```bash
python3 scripts/process-street-graphics.py
```
```bash
npx tsx scripts/generate-street-demo.ts
```

## Podklady (`grafika/zasnezena-ulice`)
| Soubor | Použití |
|---|---|
| `pozadi.png` | pozadí 1672 × 941 → 1920 × 1080 (jednotné měřítko) |
| `prvky/*.png` → `*-scena.png` | lampy (2×), lavička, strom, plůtek (2 úseky s mezerou), koš – ořez na neprůhledný obsah, kotva = skutečná pata z alfa masky (`podklady.json`); výška vůči celému PNG podle zadání |
| `ZADANI_PRO_CLAUDE.md` | zadání |

Kolizní půdorysy jen u paty (lampa, koš, kmen, lavička, plůtek) – průhledné mezery zůstávají průhledné. Strom: kmen v pravém dolním rohu (mimo místo sněhuláka), koruna překrývá projíždějící auta (řazení podle paty).

## Kamera a měřítko
- Hloubka: y 540 → 0,726, y 1080 → 1,017 (dveře domů ≈ 2,1 m; dospělý na vzdáleném chodníku ≈ 97 px, na předním ≈ 120 px).
- **Zorný úhel 23°**: s výchozím úhlem by silnice měla jen ~3 m a auta by přesahovala do protisměru. Užší úhel mění jen hloubku (vodorovné měřítko a výšky zůstávají) – silnice ≈ 6,9 m, pruhy 2,8 a 3,2 m, auta (šířka 1,75 m) se vejdou.
- Vozidla jsou v měřítku postav (stejný přepočet jako traktor v Horském městečku).

## Doprava (`src/core/sim/street.ts`, model `src/core/render/car3d.ts`)
- Pravostranná: bližší pruh zleva doprava, vzdálený zprava doleva. Trasy vodorovné – auto po délce ulice nemění velikost.
- Řízení podle vozidla vpředu (plynulý rozjezd i brzdění, rozestup roste s rychlostí), krátké mezery 6–24 s – žádná kolona. Kola se otáčí podle ujeté dráhy; za jízdy svítí světla, při brzdění brzdovky.
- **Parkování:** méně aut, než ukazuje malované značení, podle skutečných rozměrů. Přijíždějící auto si rezervuje volné místo, bliká, zpomalí po brzdné křivce a zaparkuje S-manévrem z pruhu k obrubníku. Řidič vystoupí (dveře se otevřou až v mezeře provozu) a odejde po chodníku.
- **Auta:** sedan, hatchback, kombi. Model se skládá z průřezů podél délky (`carShape` v `car3d.ts`): vyhlazený obrys (vypouklá kapota a střecha, zaoblený přechod do skel), zaoblené rameno, kabina zúžená nahoru (sklon bočních skel), zaoblené rohy v půdorysu, sloupky A/B/C, zrcátka, tmavé nárazníky, maska s žebrováním, tvarovaná světla, SPZ, práh, spáry dveří a kliky, lesk na rameni; kola s pneumatikou a otáčejícím se diskem s paprsky.
- **Sníh na autech:** souvislá zaoblená vrstva („peřina“) na střeše, kapotě a kufru, která kopíruje povrch karoserie; tloušťka se mezi buňkami mění plynule, přes hrany přečnívá převislý lem, povrch je mírně zvlněný, stínování měkké (bez fazet). Tenký zbytek po ometení je průsvitný poprašek. Skla: námraza → sníh (průsvitné → neprůhledné), boční okna od spodní hrany nahoru. Břečka od shrnováku na spodních bocích se zubatým okrajem, nad podběhy se stáčí. Buňky (co ometá majitel) zůstaly stejné. Za sněžení na stojících autech pomalu přibývá.

## Ometání a odjezd (`src/core/sim/carOwners.ts`)
- Majitel přijde po chodníku (zpoza okraje), prohlédne auto, vezme smeták a obchází stanoviště: u chodníku vzadu → vpředu → čelo → strana do silnice vpředu → vzadu → záď. Z každého dosáhne jen na svou část (střecha je přes celou šířku: ze strany chodníku jen bližší polovina). Kartáč se dotýká povrchu v dopředné části tahu, sníh ubývá jen v buňce dotyku; shluky padají dolů, vedle auta roste hromádka.
- Na stranu silnice vstoupí jen v mezeře provozu (počká na rohu auta); když tam stojí nebo jsou otevřené dveře, auta v pruhu zastaví.
- Pak uloží smeták, otevře dveře, nastoupí (ořez: tělo zakryje bok auta, vidět je otvorem dveří a skly), zavře, rozhlédne se a vyjede až do dostatečné mezery (blinkr, S-křivka z místa do pruhu). Neodjede s neprůhledným čelním sklem ani čepicí sněhu na střeše (případně obejde auto ještě jednou).
- **Nástup do auta** (`src/core/sim/carBoarding.ts`, sdílí ho majitelé i vyproštění), asi 8 s: postava stojí za zadní hranou dveří čelem ke klice → ruka přesně na klice → cvaknutí zámku (dveře se pootevřou) → tah, dveře se rozhoupnou, ruka kliku pustí, dveře dojedou na omezovač a lehce pruží → dva kroky do otvoru mezi dveře a sloupek (nohy se střídají, opěrná stojí) → otočka zády k sedadlu → sednutí na kraj sedačky s hlavou skloněnou pod rám, ruka opřená o rám → přetočení dovnitř, nohy přes práh k pedálům → předklon k dveřím, ruka na madlo, přitažení a bouchnutí (ze střechy u dveří se sesype trocha sněhu) → zapnutí pásu (ruka přes rameno ke sloupku a pás k zámku) → ruce na volant.
- **Výstup** obráceně, asi 9 s: rozepnutí pásu → (až v mezeře provozu) vnitřní klika, odtlačení dveří na omezovač → nohy ven na zem, otočka ven → opora o rám, vstane s hlavou skloněnou → odstoupí za dveře → otočí se k nim, ruka na horní roh, dotlačí a pustí – přibouchnou.
- Nastupující postava se kreslí mezi plochami auta podle své polohy: zakryjí ji otevřené dveře, kapota i bok, skly je vidět (u obsazeného auta jsou skla průhlednější) – funguje pro libovolné natočení auta (i na vjezdu čelem ke kameře). Dveře se otáčí jako tuhé těleso kolem pantu. Řidič sedí níž (pánev ~0,58 m), hlava pod střechou.
- Ometání trvá ~42 s (zadání 25–50 s), celý odjezd od příchodu ~75 s.

## Sníh na vozovce a shrnovák (`src/core/sim/roadSnow.ts`, `src/core/render/municipal3d.ts`)
- Maskovaná vrstva čerstvého sněhu nad každým pruhem po úsecích 0,5 m (pokrytí, koleje od kol, posyp) – malba silnice zůstává podklad, nic se nezeslabuje globálně. Přibývá jen při sněžení.
- Shrnovák s posypem (interval 4–7 min): oranžový vůz s šikmou radlicí (sníh k pravé krajnici) a rotačním sypačem. Odhrne pruh v šířce radlice (za ním tmavší očištěný pás), posyp nízko v omezeném pruhu. Nízká sprška dopadne na spodní boky zaparkovaných aut (strana k silnici) a zůstane vidět; u auta, kde stojí člověk, vůz zpomalí a sprška se omezí. Drobně odstřikují i běžná auta podle množství břečky.

## Zapadnutí a vyproštění (`src/core/sim/towEvent.ts`)
- Na bočním vjezdu vpravo stojí auto; u vyústění je dynamická závěj (za sněžení roste). Zhruba jednou za 10–15 min (jen když je závěj dost vysoká, nikdy víc aut naráz) se majitel pokusí vyjet: kola prokluzují, karoserie se zhoupne, nejvýš 3 pokusy.
- Vystoupí, prohlédne kola, zavolá telefonem. Traktor (s traktoristou v pracovním mundúru) přijede vzdáleným pruhem – pruh za vjezdem se zastaví (rezervace prostoru) – a zastaví závěsem u začátku pruhu.
- Majitel připojí lano u tažného oka auta (dřep), donese ho k závěsu traktoru (lano z ruky prověšené), připojí a nastoupí – mezi vozidly během tahu nikdo nestojí. Traktor se rozjede pomalu; auto se pohne, až když je lano napnuté, po své dráze z vjezdu obloukem do pruhu (ne skrz jiné auto); poloha auta drží délku lana, posun je omezen rychlostí traktoru (žádné cukání). Před koncem traktor plynule zpomalí.
- Po uvolnění oba zastaví, lano povolí, majitel ho odpojí a uloží do traktoru, traktor odjede, auto se zařadí do provozu. Za 2–4 minuty přijede jiné auto, mine vyústění, zastaví a zacouvá na vjezd (pruh za ním čeká); řidič odejde.

## Chodníky a děti
- Úklid před domy (2 úseky vzdáleného chodníku, opakuje se po 3–6 min): lopata hrne tenkou vrstvu, nabírá přiměřenou dávku a vysypává ji na hromadu u paty domu; čeká na kolemjdoucí. Odklizená dlažba zůstane vidět.
- Sněhulák: maminka s dvěma dětmi na dětské ploše vpravo dole (za plůtkem, procházejí mezerou mezi úseky) – nabírání, válení rostoucích koulí, základ, společné zvednutí prostřední koule, hlava, zdobení, prohlížení. Hotový sněhulák zůstává, v místě sběru ubyde sněhu. Děti nevstupují do vozovky.
- Procházky po obou chodnících, senioři za ruce, pejskař s dalmatinem. Hustota: 9 chodců (rodina se počítá).

## Ověření
- Galerie aktivit: **U01 Ometání auta a odjezd**, **U02 Shrnovák s posypem**, **U03 Zapadnutí a vyproštění**, **U04 Úklid chodníku**, **U05 Sněhulák s maminkou** – spustí se hned (bez čekání na náhodný interval).
- Simulace 900 s: žádný překryv aut v pruhu (nejmenší odstup 1,9 m), plynulé brzdění, žádné zaseknutí.
- `scripts/perf-check.ts`: ostatní scény beze změny (otisk stavu shodný).

## Sedadlo řidiče a interiér auta

- **Poloha řidiče** (`seatX` v `car3d.ts`, sdílí nástup, jízdu, vlečení i interiér): kořen 0,85 m za patou
  čelního skla, 0,34 m od osy na straně řidiče. Pánev je pak asi 1,4–1,5 m za přední nápravou a hlava
  u předního okraje sloupku B (≈ 48 % délky vozu od přídě) – jako u skutečných aut. Dřív seděl řidič
  předkloněný (+6°) s hlavou asi o 0,3 m vepředu.
- **Póza** (`DRIVE` v `carBoarding.ts`): trup opřený o sklopené opěradlo (~18° dozadu), chodidla
  u pedálů (~0,25 m za patou skla) s mírně pokrčenými koleny, ruce na volantu (0,33 m za patou skla).
- **Interiér**: přední sedadla (sedák, sklopené opěradlo, opěrka hlavy), zadní lavice, palubní deska
  s přístrojovým štítem, volant na sloupku, tmavá podlaha; čalounění béžové u světlých aut, jinak tmavé.
  Skla jsou trvale poloprůhledná (tónovaná), interiér je vidět; spodek zakryje bok karoserie.
- **Projíždějící auta bez postavy ze simulace** mají jednoduchého řidiče (trup v kabátě, ruce
  k volantu, hlava s vlasy nebo čepicí) – s průhlednými skly by jinak jezdila prázdná.
