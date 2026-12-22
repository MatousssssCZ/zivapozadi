# Katalog animací a aktivit

Časy a rychlosti jsou orientační startovní parametry, ne naměřené biomechanické normy. Rychlosti jsou v metrech za sekundu ve virtuálním světě; pokud engine používá pixely, převést lokálním měřítkem. Kadence je počet jednotlivých kroků za minutu, nikoli celých cyklů. Délka kroku se dopočítá podle rychlosti a kadence; odmítni kombinace neodpovídající délce nohou.

| Preset | Rychlost | Kadence | Charakter |
|---|---:|---:|---|
| Dospělý, klidná chůze | 0,85–1,15 | 90–110 | přirozený protilehlý švih rukou, stabilní trup |
| Pomalá procházka | 0,60–0,85 | 75–95 | kratší krok, volný pohled do okolí |
| Opatrně ve sněhu | 0,50–0,85 | 85–105 | krátký krok, vyšší špička, mírně širší opora |
| Senior | 0,45–0,75 | 75–100 | menší krok, střídmé pohyby rukou |
| Dítě | 0,65–1,15 | 105–140 | kratší krok, více pohybu, občasné zastavení |
| Se sáňkami | 0,55–0,85 | 80–105 | tahová ruka za tělem, lehký předklon |
| S dřívím | 0,55–0,85 | 80–105 | zatížené ruce, stabilní trup |

## Pohybové cykly
- Walk: kontakt paty nebo plošnější došlap podle sněhu, zatížení, střední opora, odraz, švih, příprava na kontakt. Každá noha má vlastní fázi posunutou přibližně o polovinu cyklu; dvojitá opora u chůze zůstává.
- Idle: obě nohy pevně, jemné dýchání a přenos váhy, pohled kolem. Neopakovat stejný pohup v přesných intervalech.
- Start/stop: první krok kratší, při zastavení dotáhnout volnou nohu. Otočka 0,4–1,2 s s přešlápnutím; neotáčet postavu jen jako plochou kartu.
- Krátký běh dítěte: odlišná animace s letovou fází a vyšší kadencí, 2–5 s, pouze v bezpečné zóně. Přechod do chůze postupný.
- Hůl: ukotvení špičky hole na sněhu při opoře, koordinace s krokem, žádné procházení tělem. Ne každý senior má hůl.

## Mikrogesta
| Akce | Trvání | Podmínka a průběh |
|---|---:|---|
| Rozhlédnutí | 2–5 s | zpomalit/zastavit; hlava, ramena, návrat |
| Úprava šály | 2–4 s | volná ruka; uchopit, přitáhnout, pustit |
| Zahřátí rukou | 3–6 s | zastavit, přiblížit dlaně k ústům, návrat |
| Zamávání | 1–3 s | viditelný adresát, volná ruka |
| Přenesení váhy | 2–5 s | idle, obě chodidla zůstanou v kontaktu nebo jeden skutečný krok |
| Krátký pozdrav | 4–12 s | dvě postavy zpomalí, otočí se, pozdraví, pokračují |
| Uklouznutí bez pádu | 1–2 s | pouze při chůzi v označené kluzké zóně; narušení opory, korekce paží, nový kontakt |

## Rekvizity a skupiny
- Taška/košík: pivot v sevřené ruce, mírné kývání s tlumením, druhá ruka volná. Zatížené rameno se může lehce snížit. Nevyměňovat ruku při zrcadlení.
- Dříví: obouruční grip, polena stabilně opřená o trup; kratší krok, omezený švih.
- Sáňky: táhlo nebo provaz mezi rukou a saněmi; tah jen při napnutém provazu, při zastavení vůle, saně sledují historii trasy s omezením zatáčení. Stopy lyžin pouze pokud je engine podporuje. Dítě nesmí sedět ve vzduchu ani táhnout těžkého dospělého.
- Rodič s dítětem: společná rychlost, rozestup cca 0,3–1 m podle držení za ruce. Při držení společný bod úchopu řešen IK obou postav; při rozpojení animace uvolnění. Občas dítě krátce předběhne, čeká a vrátí se.
- Pár: boční rozestup cca 0,6–1,1 m, nezávislá fáze kroku; při úzké cestě přechod do chůze za sebou.
- Pes: převzít stávající animace, vlastní přirozený krok; vodítko mezi rukou a obojkem, při zastavení psa přizpůsobí tempo i člověk.
- Pokleknutí k dítěti: zastavení, přiblížení, pokrčení kyčle a kolena, stabilní opora, krátká interakce, vstávání.
- Lavička: na zasněžené lavičce nikdo nesedí bez předchozího odmetení; vyžaduje alternativní grafiku čistého sedáku nebo dynamickou sněhovou vrstvu.

## Dlouhé aktivity – využít existující implementaci
Odhrnování sněhu (20–90 s) u chalupy: nabírání, přesun, odhoz, návrat; postupná změna sněhu. Sněhulák (60–180 s) v levé volné zóně: rodič a dítě, postupné koule a dekorace. Krmení ptáků (10–25 s) jen pokud existuje krmítko a přístup. Koňské sáně pouze na dostatečně široké trase, s již existujícím modelem nebo samostatnou implementací později. Nepouštět všechny aktivity současně.

## Zásady náhodnosti
Váhy variant se volí při spawnování, nikoli každý snímek. Čas gest losovat z intervalu s cooldownem; seed odvozovat stabilně od scénového seedu a ID entity. Při nesplnění podmínky akci přeskočit, nikoli okamžitě opakovaně losovat. Každá postava má omezený počet gest za průchod. Žádné hromadné synchronizované animace.
