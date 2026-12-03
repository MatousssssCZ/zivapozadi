# Plynulost chůze a bruslení

Měřené kritérium: druhá diference polohy kotníku za snímek (m, při 60 snímcích/s). Přirozený vrchol švihu
nohy je ≈ 0,01–0,02 m; skok (noha „uskočí“) se projeví jako ≥ 0,05 m v jednom snímku. Nástroj měření je
popsán níže; výsledky (40 s, jen postavy v záběru):

| scéna | chůze – max dřív → nyní | brusle – max dřív → nyní |
|---|---|---|
| Pastelové kluziště | 0,199 → 0,094 m | 0,159 → 0,021 m |
| Liberec – živý trh | 0,240 → 0,26 m (jediný případ při rozejití, jinak ≤ 0,14) | – |
| Horské městečko | 0,552 → 0,090 m | – |

## Příčiny skoků a opravy (lidé)
- **Zastavení na jeden snímek** (navázání trasy, posun ve frontě): animátor spustil dokročení a hned zase
  rozejití – póza přeskočila z chůze do klidu a zpět. Teď krátké zastavení (< 0,15 s) nechá pózu chůze
  stát; pokračování těsně po zastavení naváže ve stejné fázi.
- **Přepnutí pohledu (8 směrů) při zatáčení**: rozkročení kyčlí a „čelnost“ pánve se mění plynule podle
  skutečného natočení (ne skokem po 45°) a kostra se při změně pohledu 0,22 s prolne ze starého pohledu do
  nového (i při rychlém otáčení W → NW → NE). Při zrcadlení se neprolínají ruce a hůl (mění se, která ruka drží).
- **Chůze ↔ dokročení**: přechod se krátce prolne; opřená noha přitom stojí (kotva ve světě se neprolíná).
  Dokročení z pomalé chůze začíná z pózy, která byla vidět (ne z plného kroku).
- **Prolnutí chůze těsně pod 1** (drobné zpomalení): úpravy plné chůze (odvalení, přenos do švihu,
  zaboření do sněhu) se zapínají plynule podle prolnutí, ne prahem b ≥ 1.
- **Náhlá změna směru**: směr kroku pro pózu se otáčí plynule (≈ 0,04 s, max 12 rad/s).
- **Klidový postoj po krátkém rozejití** zůstává ten, ze kterého postava vyšla.
- **Bobování**: dítě na navazujícím úseku cesty nezastaví (rychlost se přenese).

## Bruslení
- Brusle v póze plynule dotahují cíle lokomoce (≈ 0,07 s): přepnutí série odrazů, skluzu a brzdy bez cuknutí.
- Výpočet kolena při pohledu šikmo ke kameře přechází plynule (dřív práh |směr| 0,45 → cuknutí obou nohou).
- **Odrazy nejsou synchronní**: dřív měl každý první odraz po rozjezdu přesně 1,0 s a stejné zrychlení, takže
  se po startu scény všichni odráželi v jednom rytmu. Teď má každý bruslař jiný rozjezd (0–2,6 s), jinak dlouhý
  první odraz (0,8–1,15 s) a každý další odraz kolísá ±10 % kolem jeho intervalu. Soulad fází po rozjezdu
  (0 = rozložené, 1 = všichni stejně) klesl z 0,61 na < 0,45; odrazy ve stejném snímku odpovídají náhodě.

## Testy
- `tests/skateRhythm.test.ts` – rozložené fáze odrazů po rozjezdu, brusle bez skoku.
- `tests/horse.test.ts` – plynulost kloubů koně (rozjezd, chůze, zastavení, srovnání, znovurozjezd).
- Stávající testy chůze (opora neklouže, zastavení, senioři s holí) dál procházejí.
- `tests/liberec.test.ts`: hrubá pojistka „zácp“ zvýšena na < 40 – jeden 5min běh je šumový; na 3 seedech
  vychází 22–39 před úpravami i po nich (součet 92 → 95).

## Co zůstává
- Ojediněle při rozejití (prolnutí chůze 0,4–0,6) může noha v jednom snímku poskočit o 0,1–0,26 m (Liberec);
  souvisí s navázáním opory na kotvu při prvním došlapu, oprava by porušila „opora neklouže“.
- Při zrcadlení pohledu se ruce přehodí skokem (2D zrcadlení prohodí blízkou a vzdálenou ruku).
