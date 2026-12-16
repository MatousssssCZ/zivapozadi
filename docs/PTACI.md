# Ptáci českého města

Podklady: `grafika/ptaci` (balíček ze zadání: 8 modelů, 3 krmítka, `druhy.json`, `krmitka/typy.json`). Převod SVG → data: `python3 -I scripts/convert-bird-svg.py` → `src/core/birds/birdModels.ts` (díly, úchyty, obrys pro měřítko).

## Moduly
- `src/core/birds/birds.ts` – simulace (značky scény, rezervace, výběr akcí 4 Hz, pohyb 60 Hz, hrozby, skupiny, krmítka, rorýsi, sezóna a denní doba, ladicí vynucení).
- `src/core/render/birdRender.ts` – kreslení z dílů modelu kolem jejich úchytů (hlava, ocas, složená křídla, letky, nohy) a krmítka po vrstvách (back / food / front / snow).
- Napojení: `simulation.ts` (`birdHost`: lidé, děti, psi, kočky, auta jako aktéři; odklizený sníh), `sceneRenderer.ts` (řazení podle hloubky země pod ptákem; keř částečně zakryje ptáka uvnitř), panel `Činnosti → Ptáci` (`BirdsPanel.tsx`), úprava značek na plátně (`editPaths.ts`), galerie P01, P02.

## Značky scény (`project.birds`)
- **Posedy**: bod v obraze + y země pod ním (hloubka a výška), druh (parapet / římsa, střecha / komín, větev, keř, plot, lampa), kapacita, krytý.
- **Plochy země**: polygon, podklad (dlažba, trávník, hlína, sníh, listí), potrava 0–1. Na sněhu je potravy málo; místo odklizené lopatou ji zpřístupní; semena spadlá z domku přidají potravu ploše pod krmítkem.
- **Obloha**: polygon průletů rorýsů.
- **Krmítka**: domek na sloupku, závěsný zásobník, košík na lojové koule; poloha úchytu, výchozí naplnění, potrava, plocha pro spadlá semena. Sloty a úchyty z `typy.json`.
- Scéna bez značek: ptáci se neobjeví (v seznamu činností je „＋ Přidat ptáky“). Uložené kopie demo scén převezmou značky, ale vrstva zůstane vypnutá (kompozice se nemění).

## Chování
- **Výskyt**: měsíc a denní doba (svítání, den, soumrak, noc) z nastavení. Rorýs podle měsíce: náběh 22. 4.–7. 5., úbytek 25. 7.–25. 8., jinak 0 (posuvník ho v lednu nevynutí). Ostatní podle váhy období z `druhy.json`. Noc tlumí aktivitu, sněžení snižuje počet.
- **Přílet skupin** zpoza okraje (velikost podle druhu × „velikost skupin“) k ploše země nebo na posedy; limit v jedincích platí i pro celé hejno. Odlet po čase pobytu.
- **Zem**: rozhlédnutí → přesun (holub chůze, kdy hlava setrvá ve světě a pak vyrazí vpřed; vrabec poskoky 0,10–0,16 s s výškou podle h = gT²/8; kos skoky nebo krátký běh, pauza s hlavou skloněnou k zemi) → zobání (série) → klid; péče o peří. Otočka plynule přes zúžený tvar, ne převrácením.
- **Posed**: klid (v chladu načechraný), péče o peří, přesuny po větvích / v keři (preferují se blízká místa), sestup na zem po zklidnění, krmítko (vrabec, koňadra), zpěv kosa a koňadry za svítání a soumraku v jarní a letní sezóně z vyvýšeného místa.
- **Krmítko**: rezervace volného slotu před příletem, přílet, rozhlédnutí, zobání; každá porce se odebere právě jednou. Koňadra odnese semeno na volnou větev, přidrží ho a rozklove. Závěsný zásobník po dosednutí zakývá (pták sleduje výkyv). Prázdné krmítko jen občasná kontrola. Odebrané krmítko: přilétající pták plynule odletí jinam, rezervace se uvolní.
- **Hrozby**: odhad nejbližšího míjení (1,5 s) ve světových souřadnicích. Chodec mířící k ptákovi, běžící dítě (dvojnásobný dosah), pes nebo kočka (větší dosah), projíždějící auto. Holub při slabší hrozbě jen ustoupí pár kroky. Vrabec někdy jen odskočí, jinak vzlet do keře, na posed nebo pryč. Sousedé ze skupiny reagují s vlastní prodlevou 0,08–0,45 s. Návrat na zem až po zklidnění (12 s od vyrušení, 6 s bez hrozby).
- **Let**: oblouk (Bézier) s přizpůsobenou výškou; vzlet s přikrčením, mávání (holub pravidelně, drobní pěvci série záběrů s přitažením křídel, holub klouže při sestupu), přistání se zvednutým trupem, rozevřeným ocasem a vysunutýma nohama.
- **Rorýsi**: skupina průletů po obloze ve vlastních obloucích (různé poloměry zatáček), střídání záběrů a klouzání, odlet za okraj.

## Ovládání (Činnosti → Ptáci)
Zapnutí vrstvy, celková hustota, nejvíc jedinců, posuvníky zastoupení druhů 0–100 (s podílem mezi způsobilými a důvodem nedostupnosti), velikost skupin, četnost příletů a průletů, měsíc, denní doba, seznamy posedů (druh, kapacita, kryt), ploch země (podklad, potrava), oblohy a krmítek (typ, naplnění, doplnit zásobu). Značky se táhnou na plátně. Ladění: přílet skupiny, vyrušit, ke krmítku, zpěv, rorýsi.

## Ověření (Zasněžená ulice, prosinec, soumrak)
- Determinismus: dva běhy 300 s se stejným seedem dávají shodný stav ptáků.
- 10 min: žádné dvojí obsazení posedu ani slotu, zásoba nikdy záporná. Poslední porci v domku získá jediný pták.
- Odebrání krmítka během příletu i po dosednutí: bez chyby, rezervace se uvolní, pták odletí.
- Nulová hustota: 8 ptáků → po odletech 0.
- Vyrušení za 400 s: 17× (chodec 1,2–5,8 m, dítě, auto), návraty na zem po 61–106 s.
- Červenec: rorýsi na obloze, holubi chodí, koňadra zpívá za soumraku. Květen za svítání: zpěv kosa a koňadry.
- Výkon (Node, bez GPU, 1920 × 1080): krok simulace medián 0,56 ms / 95. percentil 1,3 ms; snímek s 0 / 11 / 28 ptáky 349 / 314 / 305 ms (medián) – ptáci výkon prakticky neovlivní (kolísání je dáno ostatním děním ve scéně).

## Rozšíření (druhá etapa balíčku)
Modul `src/core/birds/birdLife.ts`, kreslení v `birdRender.ts`.
- **Hnízdění** – jedna fáze na celou relaci (`birds.nesting`: podle měsíce – březen a duben stavba, květen stavba nebo krmení, červen krmení nebo vyvedená mláďata, červenec vyvedená mláďata; nebo ručně). Hnízdní místa (`birds.nests`): vrabec škvíra / dutina / budka, koňadra dutina / budka, kos keř, holub krytá římsa, rorýs otvor pod střechou. Pták dostane úlohu, sbírá (stéblo – v keři nebo na zemi; hmyz – zobání na zemi nebo koňadra na větvi, i zavěšená zespodu), a teprve **se skutečně získaným nákladem** letí k hnízdu; rezervuje ho, zaleze (u otvoru se postupně ztratí), chvíli zůstane uvnitř, vyleze a odletí. Bez vhodného místa se nic nespustí.
- **Vyvedené mládě** – menší, kratší ocas, načepýřené; sedí u krytu, při přiblížení rodiče s potravou žebrá (třese křídly, otevírá zobák), rodič ho nakrmí zobákem do zobáku. Dospělci mláďata nenosí; mládě odletí až s rodičem.
- **Vrabec čimčará** na jaře u otvoru (zobák, pohyby ocasu a křídel).
- **Rorýs** v létě občas opustí průlety a obloukem vlétne do označeného otvoru pod střechou (zmizí v něm).
- **Pití** – mělká voda (`birds.waters`, louže kreslená ve scéně): pták dojde k okraji, ponoří zobák a nasává. **Zamrzlá louže** (výchozí v zimních měsících nebo ručně) pití vypne právě u ní a kreslí se jako led.
- **Kos** – obrací list (zobák u okraje listu, list odletí stranou, kos nakloní hlavu k odkrytému místu a zobne; jen na ploše s podkladem listí) a trhá bobule (posed s plody: natáhne se, utrhne konkrétní plod – v kresbě ubude – a polkne; v zimě a na podzim častěji). Kos dává přednost listí, trávníku a hlíně před sněhem a dlažbou.
- **Námluvy holubů** (březen–červen): samec nafoukne krk, ukloní se s rozevřeným ocasem a obchází partnerku; ta se dívá a asi ve 40 % odejde.
- **Počasí** (`birds.weather`): slabý déšť zpřístupní kosovi vlhkou půdu (víc sestupů na trávník a hlínu); silný déšť a nárazový vítr = méně příletů a přeletů (40 %), méně ptáků a přednost krytým posedům.
- **Kresba**: rozevřený ocas (dva pootočené vějíře – přistání, brzdění, námluvy), **zadní tříčtvrteční silueta** při odletu od kamery (trup zezadu, ocas k divákovi, zobák skrytý, oba kořeny křídel nad zády), u rorýse **zkrácené vzdálené křídlo** v náklonu zatáčky, mládě, náklad v zobáku (stéblo, hmyz, bobule), otočení koňadry kolem úchytu pod větví.
- **Let**: oblouk při sestupu je pozvolné klouzání (ne strmý pád), rozjezd po odrazu i zpomalení před přistáním plynulé.
- **Ptáci se na zemi nepřekrývají** (plynulé odsunutí podle velikosti druhů).
- **Vypnutá vrstva** nemá stav ani vliv na scénu (nic se nekreslí).
- **Další scény**: značky pro ptáky mají i **Horské městečko** (kaple, chalupy, lampy, smrk, sněhové pole, louže, hnízda vrabce, kosa, koňadry a rorýse, krmítko) a **Liberec – živý trh** (lampy, střechy stánků, římsy radnice, lavičky, vánoční strom, dlažba, louže, hnízda rorýse, holuba a vrabce). Zdroj: `scripts/birdMarkers.ts` (sdílí ho generátor scény; `npx tsx scripts/birdMarkers.ts` doplní jen pole `birds` do uložených demo projektů). Uložené kopie scén značky převezmou s vypnutou vrstvou.
- **Ladění** v panelu Ptáci: hnízdo, pití, bobule, list, námluvy, rorýs do otvoru (vedle přílet, vyrušení, krmítko, zpěv, rorýsi).

### Ověření druhé etapy
- Čtyři situace z přejímky (ukázky): Zasněžená ulice v prosinci za soumraku (holubi na římsách, vrabci u keřů, koňadra u zásobníku, zamrzlá louže, žádný rorýs); Horské městečko v květnu za svítání (zpěv kosa a koňadry, vrabec čimčará, kos a vrabec nosí hmyz do hnízda, rorýs vlétl do otvoru, holubí námluvy); Liberec v červenci navečer (rorýsi v obloucích, holubi na dlažbě v jiné hloubce a tempu); Horské městečko v říjnu po slabém dešti s plochou listí a bobulemi (za 400 s obráceno 7 listů, kosi snědli všech 18 bobulí).
- Mládě v červenci: rodič nasbíral hmyz, přiletěl, mládě žebralo, nakrmení zobák do zobáku.
- Determinismus (stejný seed) a žádné dvojí obsazení posedu ve všech třech scénách (400 s); krmítka: poslední porce právě jednou, odebrání během příletu i po dosednutí bez chyby a bez zbylé rezervace; nulová hustota → prázdno.
- Simulace běží v pevném kroku 60 Hz nezávisle na snímkové frekvenci náhledu a exportu, takže stav ptáků ve stejném čase je při 30 i 60 fps shodný.
- Největší posun ptáka mezi snímky: 16 px (blízko kamery v Liberci, odpovídá rychlosti letu), na ulici 8 px.
- `scripts/perf-check.ts`: s vypnutými ptáky Liberec beze změny; reference uložena znovu se zapnutými ptáky (Liberec má nově ptáky).

## Omezení
- Projekt nemá mapu sněhu pro celou scénu – plochy země jsou označené ručně (sníh / dlažba); dostupnost potravy podle odklizení funguje jen v úsecích, které odklízí lopata.
- Nejsou zvuky (zpěv je jen pohyb zobáku a postoj).
- **Pastelová kluziště** (1, 2, 3 – stejné pozadí) mají také značky: komíny, štíty, balkon, truhlíky nad dveřmi, lampy, holé stromy, vánoční strom, keříky (smrček s bobulemi), stánek, lavička, koš; ušlapaný sníh mezi domy a ledem a sněhový val vpředu (led je jen pro bruslaře), obloha nad střechami, hnízda (vrabec, rorýs, koňadra, kos) a domek-krmítko u lavičky. Determinismus a obsazenost ověřeny (400 s).
- Všechna malovaná pozadí jsou zimní – jarní, letní a podzimní situace se ověřují přepnutím měsíce na zimních scénách; plochu listí v říjnovém testu je potřeba doplnit ručně (žádná scéna listí nemá). Tramvajová ulice zatím značky pro ptáky nemá.
- Pták v otvoru hnízda se zprůhlední (otvor není ořezový tvar); keř zakrývá ptáka jen několika plochami v barvě keře.

## Čitelnost na videu (zvětšení, blízko kamery)

- `birds.size` – zvětšení při kreslení (výchozí **1,6**); drobní ptáci se zvětšují víc (×(25/délka)^0,3),
  takže vrabec ~28 cm, holub ~49 cm. `size: 1` = skutečná velikost.
- `birds.near` – přednost blízkým místům (výchozí 1): posedy nízko v obraze mají vyšší váhu,
  body na zemi se losují víc v bližší části plochy. `0` = rovnoměrně jako dřív.
- `birds.nearPass` – nízké průlety hejnka popředím (výchozí 1 = každých ~25–60 s, `0` = vypnuto):
  holubi / vrabci / kosi přeletí zleva doprava (nebo naopak) v pásu 86–98 % výšky obrazu,
  0,8–1,8 m nad zemí, a zmizí za okrajem. V noci se nekonají, v dešti a větru jsou vzácnější.
