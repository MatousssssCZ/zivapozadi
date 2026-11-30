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

## Omezení
- Projekt nemá mapu sněhu pro celou scénu – plochy země jsou označené ručně (sníh / dlažba); dostupnost potravy podle odklizení funguje jen v úsecích, které odklízí lopata.
- Nejsou zvuky (zpěv je jen pohyb zobáku a postoj).
- Hnízdění, vyvedená mláďata, pití z vody, obracení listí a sběr bobulí nejsou implementované (ulice v prosinci je nevyžaduje). Posedy keřů s bobulemi jsou označené, ale kos z nich zatím netrhá plody.
- Zadní tříčtvrteční silueta při odletu od kamery a rozevřený tvar ocasu nejsou dokreslené; ocas se jen roztáhne.
- Ostatní demo scény zatím nemají značky pro ptáky.
