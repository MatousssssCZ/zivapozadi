# Útulnost scény (etapy A–F)

Jemné světelné efekty, které dělají malovaná pozadí „živými“ a útulnými. Vše je čistá funkce času
a semínka scény (žádný stav simulace) – náhled i export dají stejný obraz, simulace se nemění.

Nastavení: **📋 Činnosti → 🕯 Útulnost** (pole `cozy` v projektu). Scéna bez útulnosti ji může
dostat tlačítkem „＋ Přidat útulnost“ v seznamu činností.

## Co dělá

| Efekt | Popis |
|---|---|
| Dýchající okna | Každé okno má vlastní život: asi 18 % oken je na začátku tmavých a během stmívání se postupně rozsvítí; občas některé okno na 3–9 minut zhasne (nikdy hromadně). |
| Svíčka a televize | Asi 12 % obytných oken má teplé mihotání svíčky, 8 % namodralé střídání jasu televize. |
| Rozmazané postavy | Za záclonou občas (po 40–160 s, na 4–9 s) projde nebo se zastaví a vrátí měkký stín postavy (hlava a ramena). |
| Záře pod okny | Okna přízemí a výlohy vrhají teplou měkkou skvrnu světla na chodník u fasády (výše „pata fasád“). |
| Stmívání | Modrá hodina: během nastavené doby (výchozí 300 s) scéna jemně zmodrá a ztmavne; svítící okna se pak teplem prosadí víc. |
| Rozsvěcení lamp | Lampy se v prvních 3–25 s rozsvítí jedna po druhé s krátkým bliknutím (zap – vyp – zap); dokud nesvítí, sklo lucerny je tmavé a nesvítí ani na zem a postavy. |
| Světýlka na stromku | Vánoční strom s body světýlek: každé světýlko trvale svítí (teplá bílá, jantarová, červená, zlatá, výjimečně modrá), jemně dýchá ve vlastní fázi, shora dolů přebíhá pomalá světelná vlna, občas se jednotlivé zatřpytí; kolem stromu měkká záře a teplý odlesk na zemi. |

Efekty se kreslí jen na **teplé svítící sklo** okna v pozadí (maska z barvy pixelů), takže rám
a kámen kolem zůstávají; stín postavy se kreslí na celou tabuli (sklo i záclonu) bez rámu.
Při omezeném pohybu (reduced motion) se vypne svíčka, televize, vlna a třpyt světýlek.

## Vzduch (etapa D)

| Efekt | Popis |
|---|---|
| Sníh ve dvou vrstvách | Drobné vzdálené vločky padají za lidmi a objekty, střední a velké před nimi; navíc pár velkých měkkých (neostrých) vloček těsně před kamerou. |
| Třpyt vloček ve světle | Vločka, která proletí kuželem rozsvícené lampy, se teple rozzáří (síla podle vzdálenosti od lucerny a podle rozsvícení lampy). |
| Pára z dechu | Každá venkovní postava zhruba každé 3–5 s vydechne krátký obláček od úst ve směru pohledu; obláček zůstává ve vzduchu (jdoucí postava z něj odchází), stoupá, roste a vítr ho unáší. Mluvící a smějící se postavy mají dál své obláčky ze simulace. |
| Opar v dálce | Světlý namodralý závoj nejsilnější těsně nad obzorem (pata vzdálených domů) a dvě pomalu plující mlžné lavice; při stmívání tmavne. |
| Prostorová mlha | Šest tenkých přízemních vrstev v hloubce (od chodníku po patu vzdálených domů), zařazených mezi postavy a objekty podle hloubky: co je dál, zahalí víc vrstev; nohy víc než hlavy. Nepravidelná horní hrana a cáry pomalu plují (každá vrstva jinou rychlostí, s větrem); kolem rozsvícených lamp se mlha jemně rozzáří. Síla 0–1 (ulice 0,35, kluziště 0,45 = lehká); nálady: Klidný večer 0,4, Rušný trh 0,1, Ospalé ráno 0,75, Sněhová vánice 0,5. Náklad ~1–4 % času snímku. |

Panel Útulnost → oddíl **Vzduch** (přepínače a síla oparu 0–1). Kluziště: opar 0,6, ulice 0,3
(domy jsou blízko). Vzduch je jen kresba – simulace ani její stav se nemění.

## Klidné tempo (etapa B)

Na rozdíl od světla a vzduchu mění tempo **simulaci** (chování postav a ptáků) – proto je jen ve scénách,
kde je zapnuté (ulice, kluziště); ostatní scény se chovají přesně jako dřív.

| Chování | Popis |
|---|---|
| Zastavení na trase | Procházející se občas (zhruba u 40 % průchodů) na 2,5–6 s zastaví: podívá se do rozsvíceného okna nad sebou, na vánoční strom, nebo nahoru do sněžení – pak plynule pokračuje po své trase. Jen sám (ne s dítětem, psem ani přítelem) a ve vnitřní části obrazu. |
| Lavičky | Kolemjdoucí si občas zajdou sednout (ulice: lavička u lampy se 2 místy; kluziště: lavička u branky, vždy 2 místa zůstanou bruslařům). |
| Krmení ptáků | Asi polovina sedících krmí ptáky: dívá se před sebe, každé ~4,6 s sáhne do klína a švihem ruky rozhodí drobky; před lavičkou přibývají drobky (nejvýš 18). Holubi a vrabci (i kos) se k drobkům slétnou, zobou a chodí mezi nimi; krmící je neplaší, ostatní kolemjdoucí ano. |
| Pomalejší chůze | Ve sněžení a za soumraku chodí lidé klidněji (až o ~15 %); bruslaři beze změny. |

Panel Útulnost → oddíl **Tempo a lavičky** (šance zastavení, sednutí, krmení; pomalejší chůze; výběr laviček).
Ověřeno: deterministické (dva běhy shodné), nikdo nezůstane stát déle než trvá zastavení; za 15 min
na ulici ~35 zastavení a 5× krmení (až 7 ptáků u drobků), na kluzišti ~47 zastavení a 4× krmení.

## Drobné laskavosti (etapa C)

| Chování | Popis |
|---|---|
| Péče o dítě | Rodič s dítětem se při procházce občas zastaví, otočí se k dítěti a oběma rukama mu upraví šálu (~2,4 s); dítě se na něj podívá. |
| Hraní se sněhem | Pak si dítě nabere sníh a vyhodí ho do vzduchu (sníh se rozprskne a spadne), rodič se dívá; pak jdou dál. |
| Zastavení se psem | Majitel psa se občas zastaví na 7–11 s – pes si sedne a majitel ho pohladí (stávající chování Z03). |
| Hlazení cizího psa | Kolemjdoucí, který jde kolem sedícího psa (do 2,2 m), se u něj zastaví a pohladí ho. |
| Kočka za oknem | Kočka sedí dole na vnitřním parapetu rozsvíceného okna za sklem: příčky, rám a květiny na parapetu ji zakryjí, je tlumená proti světlu s odleskem skla; rozhlíží se a občas se olizuje (ulice 2; panel Útulnost → Kočky za oknem). Na kluzišti nejsou – okna mají hustou mřížku příček. |

Ověřeno: deterministické, nejdelší zastavení ≤ 11 s; kluziště za 15 min: 10 zastavení se psem, 8 u cizího
psa, 9 pohlazení, 4× péče a hraní se sněhem. Na ulici chodí rodiny s dítětem méně, tam se péče objeví vzácně.

**Sezení na lavičce:** dlouhý kabát vsedě leží přes stehna a od kolen padá jen zbytkem délky. Sedící se
natočí ze sedáku (dřív krok davu vrátil natočení zpět na směr chůze a postava seděla bokem ven z lavičky):
lavička čelem ke kameře → pootočení ~70° ke středu lavičky (přímo zepředu by se stehna zkrátila a postava
by vypadala, že stojí). Místo k sezení má volitelnou výšku pánve `seatH` (délky nohy, výchozí 0,56);
malovaná lavička na ulici má vyšší sedák (0,72).

## Vizuální jednota (etapa E)

| Úprava | Popis |
|---|---|
| Sladění barev | Postava dostane jemný nádech průměrné barvy pozadí kolem sebe (světlo prostředí) – nepůsobí jako nalepená. |
| Opar podle hloubky | Vzdálené postavy jsou světlejší, chladnější a s nižším kontrastem, stejně jako malované domy v dálce. |
| Měkké stíny | Kontaktní stín je široká rozmazaná chladně modrá elipsa s tmavším jádrem pod chodidly (místo ostré elipsy). |
| Změkčení obrysů | Vzdálené postavy se nepatrně rozostří (0,2–0,5 px), aby jejich linky nebyly ostřejší než malba. |

Jen kresba (simulace beze změny); panel Útulnost → Vizuální jednota. Ulice a kluziště: síla 0,6.
Náklad: asi +15 % času vykreslení snímku (každá postava se kreslí izolovaně, jako dosud postavy u lamp).

## Tichý režisér a nálady (etapa F)

**Tichý režisér** hlídá rytmus klidných chvilek: naráz je zastavených nejvýš `maxPauses` lidí (výchozí 2)
a mezi začátky zastavení uplyne aspoň `gap` sekund (výchozí 4) – scéna nikdy nezamrzne v hromadném
postávání. Výjimka: zastavení u cizího sedícího psa (reakce na situaci). Panel Útulnost → Tempo a lavičky.

**Nálady** (panel Útulnost → Nálada) – jedním výběrem nastaví světlo, stmívání, okna, vzduch, sněžení,
tempo, režiséra a počet lidí (poměrem k původní hodnotě scény, uložené při první volbě; tlačítko
„Původní nastavení scény“ vše vrátí):

| Nálada | Co nastaví |
|---|---|
| Klidný večer | hlubší modrá hodina (síla 0,85), všechna okna svítí, lehké sněžení, častá zastavení a sezení, až 3 zastavení naráz, o 20 % méně lidí, pomalejší chůze |
| Rušný trh | jen mírné stmívání, o 40 % víc lidí, svižnější chůze, málo zastavení (nejvýš 1 naráz), slabý opar |
| Ospalé ráno | bez stmívání, ranní světlý chladný závoj a nižší sytost, 55 % obytných oken zhasnuto, lampy nesvítí, hustý opar, málo lidí, pomalá chůze |
| Sněhová vánice | husté sněžení (1,6) se silným větrem a poryvy, silný opar, vločky září u lamp, lidé spěchají (zastavení vzácně) |

Ověřeno na ulici (10 min): výchozí 25 zastavení / ~12 lidí; Klidný večer 25 / 11; Rušný trh 19 / 16;
Ospalé ráno 15 / 9; Sněhová vánice 8 / 11. Na kluzišti se počet lidí mění méně (většinu tvoří bruslaři
s pevným počtem).

## Nastavení

- **Síla efektů** 0–1 (výchozí 0,6 = jemné).
- **Stmívání**: zapnuto, délka (s), síla (0–1).
- **Lampy se rozsvítí**, **Světýlka na stromku**, **Rozmazané postavy** – přepínače.
- **Pata fasád (y)** – výška chodníku u domů; prázdné = bez záře na zemi.
- **Okna**: seznam obdélníků (druh okno / výloha, šířka, výška). „🔍 Najít okna automaticky“ najde
  teplá svítící okna v obrázku pozadí (ručně přidaná okna zůstanou); „✎ Upravit na plátně“ – tažení
  levého horního rohu. Zóna činnosti ukazuje všechna okna a patu fasád.

## Scény

- **Zasněžená ulice** – 51 nalezených oken + ručně výloha pekařství, pata fasád y = 548.
- **Pastelová kluziště 1–3** – 36 oken, pata y = 727, světýlka na stromku (90 bodů).
- **Liberec – živý trh**, **Náměstí s radnicí**, **Živý trh** – světýlka na stromku (110 bodů
  nalezených v obrázku stromu jako malé jasné teplé skvrny).

Uložené kopie demo scén převezmou útulnost a body světýlek při dalším otevření (`demoRefresh`).
Hledání oken a světýlek a zápis do demo scén: `npx tsx scripts/cozyMarkers.ts` (výsledek i pro
generátory scén je v `scripts/data/cozy-windows.json`).

## Soubory

- `src/core/cozy/cozy.ts` – konfigurace, stmívání, rozsvěcení lamp, stav okna v čase, hledání oken.
- `src/core/render/atmosphere.ts` – opar, pára z dechu, třpyt vloček, velké vločky v popředí.
- `src/core/render/cozyRender.ts` – kreslení oken, záře na zemi, stmívání, světýlek, nerozsvícené lucerny.
- `src/renderer/panels/CozyPanel.tsx` – panel v editoru.
