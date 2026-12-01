# Útulnost scény (etapy A a D)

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

Panel Útulnost → oddíl **Vzduch** (přepínače a síla oparu 0–1). Kluziště: opar 0,6, ulice 0,3
(domy jsou blízko). Vzduch je jen kresba – simulace ani její stav se nemění.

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
