# Kůň se saněmi

Občas projede scénou kůň krokem a táhne vánoční saně. Na kozlíku sedí kočí s opratěmi, vzadu cestující pod dekou (nebo dárky). Ve sněhu zůstávají otisky kopyt a dvě stopy ližin.

Spřežení je ve dvou scénách:

- **Horské městečko**: jede po silnici ve vzdálenějším pruhu než traktor. Se sněžným traktorem se na silnici střídá: traktor nevyjede, dokud jsou saně na silnici, a saně počkají, než traktor odjede.
- **Pastelová kluziště** (všechny tři varianty): jede podél promenády mezi domy a kluzištěm, před zpěváky koled. Když stojí nebo jde chodec v cestě, kůň zpomalí a případně zastaví. Chodci spřežení obcházejí.

## Chůze koně (čtyřdobý krok)

- **Pořadí došlapů v cyklu:** LH 0 → LF 0,25 → RH 0,5 → RF 0,75 (levá zadní, levá přední, pravá zadní, pravá přední).
- **Podíl opory:** D = 0,68. Na zemi jsou vždy aspoň dvě nohy a nikdy nenastane fáze letu. Před každým zvednutím nohy se to ještě ověří.
- **Výchozí krok:** rychlost 0,8 m/s (nastavitelná 0,6–1,0), délka kroku 1,28 m, doba cyklu 1,6 s.
- **Fáze cyklu** postupuje s uraženou dráhou. Při rozjezdu a zastavování má nejmenší tempo, takže každý švih se dokončí nejpozději za 0,85 s a žádná noha nezůstane ve vzduchu.
- **Kopyto v opoře** je ukotvené ve světě a vůbec se nehýbe. Při odvalení se zvedá pata kolem špičky, špička zůstává na místě.
- **Dráha švihu:** vodorovně podle minimálního trhu q = 10u³ − 15u⁴ + 6u⁵, svisle zdvih · sin²(πu). Zdvih je 0,044 H u zadních a 0,062 H u předních nohou, H = 1,6 m (kohoutek).
- **Cíl došlapu** se spočítá při zvednutí nohy: kde bude tělo v okamžiku došlapu, plus polovina délky opory dopředu. Počítá se se zrychlením nebo brzděním. Při zastavování míří došlap pod tělo v cílovém bodě.
- **Pojistka při rozjezdu:** když zrychlování prodlouží oporu a noha zůstane příliš vzadu, zvedne se dřív. I tehdy platí podmínka aspoň dvou opor.
- **Stavba nohy odspodu:**
  - kopyto → korunka → spěnka, s úhly podle fáze: zatížení v půli opory (spěnka klesne), odvalení přes špičku, ohnutí ve švihu;
  - holeň, kde u přední nohy se ohýbá zápěstí a u zadní hlezno;
  - horní část dvoučlánkovou IK. U přední nohy se lopatka natáčí s nohou a loket se ohýbá dozadu. U zadní nohy se koleno ohýbá dopředu.
  - Délky článků jsou stálé. Kdyby horní část nedosáhla, zmenší se ohnutí, ale kopyto zůstane tam, kam patří.
- **Tělo:**
  - plec a pánev se kývají dvakrát za cyklus v protifázi (0,0085 H), což dává klopení asi 1–2°;
  - krk kývá dvakrát za cyklus, hlava pohyb krku zčásti vyrovnává;
  - ve stoji jen pomalé drobné pohyby hlavy.

## Stavy spřežení

| Stav | Co se děje |
|---|---|
| `EXITED` | Spřežení je mimo scénu a čeká na další průjezd (první za 6–18 s, další za 3–6 min). |
| `PREPARE_START` | Kočí přitáhne opratě, kůň zvedne hlavu a uši (0,9 s). |
| `STARTING` | Plynulý rozjezd za 2–4 s (výchozí 3 s). |
| `WALKING` | Krok stálou rychlostí. |
| `STOPPING` | Rovnoměrné dobrzdění přesně do cílového bodu. Funguje z kterékoli čtvrtiny cyklu. |
| `SETTLING` | Nohy, které nestojí pod tělem, postupně přešlápnou (vždy zůstávají aspoň tři na zemi). |
| `WAITING` | Stojí. Čeká na uvolnění cesty (1,5 s volno) nebo na konec zastávky, pak `PREPARE_START`. |

- **Start a konec průjezdu:** spřežení začíná celé mimo obraz. Průjezd končí, když jsou kůň i saně celé za okrajem.
- **Rezervace koridoru:**
  - před nosem se hlídá pás 4,5 m dlouhý a ±0,95 m široký (chodci, psi, traktor);
  - když je v něm překážka blíž než 3,6 m, kůň zpomalí; blíž než 1,2 m zastaví;
  - spřežení se přidává do překážek davu, takže chodci kolem něj procházejí.
- **Počítání chodců:** posádka se nepočítá do hustoty chodců (postavy s rolí `coachman` a `sleigh` sedí v saních a nechodí).

## Kresba koně (tvar)

- **Nohy** se kreslí jako souvislý obrys s anatomickými šířkami podél kostry, ne jako tyčky. Obrys je spočtený kolmo na články v obraze, takže sedí i při ohnutí ve švihu.
  - Přední noha: pleco s hřebenem lopatky, ramenní kloub, trojhlavý sval a loketní hrbol, svalnaté předloktí, ploché zápěstí s hrbolkem vzadu, holeň se šlachami, spěnka s rousem, korunka, kopyto.
  - Zadní noha: stehno navazující na záď, koleno, bérec, Achillova šlacha a patní hrbol hlezna.
  - Spodní část nohy plynule přechází do tmavé barvy (u hnědáka černé „ponožky“).
  - Kopyto má stěnu s leskem, korunkový lem a podkovu.
- **Trup:** kohoutek, prohnutí hřbetu, bedra, hrbol kyčle a záď. Dále sedací hrbol, slabina se záhybem, břicho se stínem, prsní sval a jemná žebra. Světlo dopadá na záď, plece a hřbet.
- **Krk:** šíjový sval a jugulární žlábek.
- **Hlava:** je kratší a plnější, s kulatou čelistí, lícním hřebenem a nosní kostí. Má mulec, nozdru ve tvaru čárky (při výdechu se rozšíří), pysky a bradu. Oko má nadočnicový oblouk, víčko, duhovku, odlesk a řasy. Uši mají tvar listu s tmavým vnitřkem.
- **Hříva a ocas:** hříva je ze zvlněných pramenů, které se zpožďují za pohybem krku, a má ofinu. Ocas je plný, z pramenů žíní, a pohupuje se.

## Saně a postroj

- **Saně** se drží za koněm přes pevné oje. Poloha saní na trase se dopočítá tak, aby vzdálenost od čepu ojí k poutku na sedélku byla přesně délka ojí (2,0 m modelu), a to i v zatáčce. Saně tak nikdy nenajedou do koně.
- **Ližiny** jsou na sněhu. Skříň se mírně naklání a kymácí podle profilu cesty (deterministicky podle ujeté dráhy).
- **Postroj:**
  - chomout s rozpínkami (hames) a postraňky k rozvoře na saních;
  - sedélko s kroužky (terrety), podbřišník, poutka ojí;
  - podocasník, zádržka kolem zádě s nákolním řemenem;
  - uzdečka s udidlem;
  - opratě vedou od udidla přes kroužky na sedélku do rukou kočího.
- **Vrstvy podle hloubky:** vzdálené nohy → vzdálená oj a postraňek → trup, ocas, krk, hlava, hříva → postroj → bližší nohy → bližší postraňek a oj → opratě.
  - Saně kreslí: vzdálenou ližinu → vzdálený bok zevnitř → interiér → posádku → deku → bližší bok → bližší ližinu → lucernu.
  - Oba směry jízdy se kreslí ze 3D bodů promítnutých kamerou scény. Nic se nezrcadlí a perspektiva sedí ve světových jednotkách.
- **Vedlejší pohyby** (seedované, s odstupy): uši (natočení dozadu, záškub), mrkání, švihnutí ocasem, pohození hlavou, hříva a ocas se pohupují s krokem, gesta cestujících (ukázání, zamávání), kočí lehce přitahuje opratě při zastavování.
- **Dech:** obláček páry od chřípí asi každé 2,4 s v chůzi a 3,2 s vestoje. Chřípí se při výdechu rozšíří.
- **Sníh:** otisky kopyt při každém došlapu (nejvýš 160), dvě souvislé stopy ližin zaznamenané po dráze (nejvýš 700 bodů na ližinu) a odlétající sníh při zdvihu kopyta. Stopy zapadají za 10 min, při sněžení za 4 min.

## Nastavení (panel Činnosti → Kůň se saněmi)

| Nastavení | Výchozí hodnota | Poznámka |
|---|---|---|
| Zapnuto | ano | |
| První průjezd | 6–14 s (hory), 10–18 s (kluziště) | |
| Četnost | pauza 180–360 s | jeden průjezd za 3–6 min; vždy jen jedno spřežení (`maxConcurrent` 1) |
| Rychlost | 0,8 m/s | omezeno na 0,6–1,0 |
| Směr | střídavě | dále zleva, zprava, náhodně |
| Kůň | hnědák (hory), ryzák s lysinou (kluziště) | |
| Saně | vínové (hory), zelené (kluziště) | |
| Posádka | kočí a cestující | dále jen kočí, nebo kočí a dárky |
| Ozdoby | zapnuto | zvonky, chvojí s mašlí, bambule, lucerna |
| Zastávka uprostřed záběru | vypnuto | místo 0,15–0,85, délka 6–10 s |
| Pára | zapnuto | |
| Stopy | zapnuto | |
| Odletující sníh | zapnuto | |
| Zvuk | vypnuto | scéna zatím zvukové efekty nevytváří, volba je jen připravená |
| Seed | seed projektu | |

- **Ladicí parametry** jsou v `debug` a jsou omezené: rampa rozjezdu 2–4 s.
- **Trasa** se upravuje přes „Upravit trasu…“. Rohy se zaoblí stejně jako u traktoru. Začátek i konec musí být daleko mimo obraz.
- **Tlačítko „Projet teď“** spustí průjezd hned.

## Vývojový náhled

V menu otevřete Laboratoř postav a zvolte Postava → **Kůň se saněmi**. Náhled nabízí:

- neutrální pozadí;
- rychlost 1×, 0,5× a 0,25× (výchozí);
- pauzu a krok o 1 nebo 6 snímků;
- volbu směru, koně a saní;
- tlačítko „Překážka v cestě“ (zastavení a znovurozjezd z libovolné fáze).

Překryvy:

- kontakty kopyt (zelená = opora, oranžová = švih);
- kostra nohou;
- dráhy kopyt;
- body uchycení (poutka ojí, chomout, kroužky, čepy ojí, rozvora);
- obálka spřežení (překážka pro chodce);
- popisky LH / LF / RH / RF s oporou nebo švihem.

## Plynulost nohou koně

Póza nohy navazuje bez skoku: postup opory se počítá z uražené dráhy od došlapu, švih začíná přesně v póze v okamžiku zdvihu (i předčasného), kopyto se otáčí kolem špičky a střed otáčení se ve švihu plynule přesune; ohnutí ve švihu má nulovou rychlost na začátku i konci; když noha nedosáhne, ohnutí se zmenší / lopatka vysune plynule (nejmenší nutná změna), horní část nohy se nikdy úplně nenapne (u napnutého kloubu by IK škubala); krátký krok (srovnání nohou) má menší ohnutí. Druhá diference polohy kloubu za snímek je ≤ 0,025 m modelu (dřív až 0,14).

## Testy (`tests/horse.test.ts`)

- **Pořadí došlapů:** LH → LF → RH → RF deset cyklů za sebou.
- **Opory:** vždy aspoň dvě (chůze, rozjezd, zastavování, srovnávání).
- **Kotvy:** špička kopyta v opoře se nepohne (odchylka < 1e-9). Kopyto je vždy tam, kam ho řízení posílá (chyba dosahu < 0,1 mm).
- **Délky článků** nohou jsou stálé (< 1e-6).
- **Oje:** vzdálenost čep → poutko je rovna délce ojí, i v zatáčce.
- **Saně** nikdy nenajedou do koně (mezera > 0,2 m).
- **Krok při 0,8 m/s:** doba cyklu 1,5–1,7 s, podíl opory 0,68 ± 0,03.
- **Nezávislost na kroku simulace:** 30, 60 i 120 Hz dávají stejné pořadí došlapů a stejnou dráhu (± 5 cm).
- **Zastavení v každé ze čtyř čtvrtin cyklu:** švih se dokončí do 0,9 s, kůň stojí ve `WAITING` se všemi kopyty na zemi a po uvolnění cesty se znovu rozjede.
- **Plynulost:** žádný kloub nohy nepřeskočí (druhá diference < 0,03 m za snímek) při rozjezdu, chůzi, zastavení i srovnání.
- **Celý průjezd se zastávkou:** `PREPARE_START → STARTING → WALKING → STOPPING → SETTLING → WAITING → PREPARE_START → STARTING → WALKING → EXITED`.

## Soubory

- `src/core/horse/gait.ts`: řízení kroku (stavy nohou, kotvy, švih, události).
- `src/core/horse/rig.ts`: anatomie, skládání nohou (IK), kývání trupu, krku a hlavy.
- `src/core/horse/team.ts`: stavový automat, saně na ojích, koridor, stopy, vedlejší pohyby.
- `src/core/horse/route.ts`: trasa ve scéně (osa, měřítko modelu, „mimo obraz“).
- `src/core/render/horseRender.ts`: kresba koně, postroje, ojí, opratí a stop.
- `src/core/render/sleighRender.ts`, `src/core/render/mesh3d.ts`: low-poly 3D saně.
- `src/core/sim/simulation.ts`:
  - `stepHorse`: částice a dech;
  - `placeSleighRiders`: kočí sedí v póze `reins`, cestující v póze `ride`;
  - `sleighNow`;
  - překážky pro dav.
- `src/renderer/panels/HorseSleighPanel.tsx`, `src/renderer/panels/HorseLab.tsx`: panel a náhled.
- `scripts/horseSleigh.ts`: doplnění do demo scén (`npx tsx scripts/horseSleigh.ts`).

## Omezení

- **Kůň** je stylizovaný vektorový bokorys poskládaný z promítnutých 3D bodů. Při pohledu výrazně zepředu nebo zezadu by působil plochý. Trasy vedou napříč záběrem, takže je vidět vždy z boku nebo ze šikma.
- **Ověřeno na statických snímcích a testech**, ne prohlížením pohybu ve videu.
- **Zvuk** se zatím nevytváří.
- **Na pastelových kluzištích** jde kůň přes promenádu. Když tam chodci dlouho stojí (rozhovor), kůň čeká, dokud neodejdou. Kočí je nijak neodhání.
