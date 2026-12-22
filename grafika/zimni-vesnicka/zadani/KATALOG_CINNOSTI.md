# Katalog živých činností – animační a funkční specifikace
Časy jsou orientační sekundy skutečného videa, ne scénového dne. Každá položka je aktivita s podmínkami, rezervacemi, přípravou, smysluplným výsledkem a návratem/novou cestou. P0 = funkční jádro, P1 = rozšíření běžné rutiny, P2 = pozdější obohacení. Pokud chybí grafika nebo existující modul není kompatibilní, aktivitu ponech disabled a uveď blokátor, nikoli náhražku, která kazí obraz. Použij původní ANIMACE.md pro chůzi, úchopy a přechody.

| ID / priorita | Aktivita a podmínka | Sekvence a fyzický detail | Dopad, délka |
|---|---|---|---|
| A01 P0 | Odhrnování sněhu; dospělý, sníh na zápraží, lopata | Vyjde s lopatou → dorazí k úseku → střídá postoj, zatlačí lopatu po povrchu, nabere, zvedne s pokrčením kolen/předklonem, otočí trup a odhodí stranou → posune o krok → opakuje → odnese lopatu | Lokální úbytek pokrývky, hromada vedle cesty; 30–120 s; žádná nekonečná práce na holé zemi |
| A02 P0 | Nošení dříví; nízká zásoba doma a dostupná polena | Přijde k hromadě → pokrčí kyčle a kolena → postupně vezme 2–5 polen, přidržuje oběma rukama u trupu → vstane → pomalý krok → odnese do domu | Hromada ubude, domácnost získá palivo; 35–90 s |
| A03 P1 | Štípání; dospělý, volný špalek, sekera a surová polena, mimo dětskou zónu | Vezme poleno, položí na špalek → narovná se, obouruční úchop, kontrolovaná práce celého těla a kontakt nástroje → rozdělí poleno → odloží kusy → opakuje 3–8× → odloží sekeru | rawLogs klesne, splitLogs naroste; 45–150 s; nástroj nepřechází tělem, žádné zbytečné svištění |
| A04 P1 | Zametání zápraží; lehká vrstva čerstvého sněhu, koště | Přijde s koštětem → šikmé tahy přes práh, přenáší váhu, postupuje malými kroky → sklepne koště → uklidí je | Místní úbytek sněhu; 20–60 s |
| A05 P1 | Nabírání vody; nízká voda doma, existující studna a vědro | Prázdné vědro v ruce → příchod ke studni → použije páku/kliku podle typu studny, obě ruce dle rekvizity → naplní vědro, zvedne zatíženou rukou → vrátí se pomaleji | Vědro plné, zvýšení waterStock při návratu; 45–120 s; žádná voda bez vizuálně vhodné studny |
| A06 P1 | Nákup/pekařství; otevřeno, zásoby nízké | Vyjde s košíkem → obchodní vchod → za zákrytem proběhne nákup → vyjde s plnějším košíkem → domů | Změní se rekvizita a foodStock; 45–150 s; nevyžaduje render interiéru |
| A07 P1 | Pošťák; příchod zvenčí, seznam adres | Chůze s brašnou → u domu zastaví → vyjme obálku, předá u dveří nebo vloží do graficky existující schránky → pokračuje 3–5 adres → odchod | Každá adresa max 1 doručení v rámci obchůzky; 2–6 min |
| A08 P1 | Rozvoz zásob; kůň, saně, náklad, široká trasa | Příjezd v kroku → plynulé brzdění před stanovištěm → vozka sesedne, předá či vyloží pytle/polena → vrátí se na sedadlo → odjede | Cargo se po dávkách snižuje, zásoby u domu rostou; 1–4 min; existující koňská animace musí odpovídat rychlosti, tažné postroje připojené |
| A09 P1 | Krmení slepic; kurník, zrní, hejno | Otevře dvířka → slepice po jedné vyjdou → rozsypává zrní gestem ruky → ptáci jednotlivě přicházejí, zobou, hrabou → člověk odnese nádobu | Zrní ubývá, v noci návrat hejna; 40–120 s; ptáci neběží synchronně |
| A10 P1 | Seno pro koně; hospodářská zóna | Vezme menší otýpku, nese oběma rukama, položí na určené místo → kůň skloní hlavu, žvýká, posune váhu | hayStock ubývá; 30–90 s; lze řešit mimo rám, je-li hospodářství neviditelné |
| A11 P0 | Krmení ptáků; existující krmítko | Přinese nádobku → dojde k základně, natáhne ruku, otevře/doplní → odstoupí → ptáci po prodlevě přilétají a individuálně odletují | Seed level roste, zobáním ubývá; 15–35 s člověk, 1–5 min návštěvy |
| A12 P0 | Rodič s dítětem; dva účastníci, volná cesta | Vyjdou spolu → držení rukou přes společný úchop → dítě občas pustí, předběhne o krátký úsek, čeká → znovu se spojí → společný cíl | Rodina se vrací spolu, žádné odtržení náhodným despawnem; 45–120 s |
| A13 P1 | Tažení dětských saní; volná cesta a saně | Rodič nebo starší dítě uchopí provaz → dítě nastoupí a sedí na sedáku → rozjezd s napnutím → přirozený tah a zpoždění saní při zatáčení → zastaví → dítě vystoupí | Stopy lyžin, změna obsazení; 40–120 s |
| A14 P1 | Sáňkování; reálný svah mimo cestu, povolená dráha a dojezd | Dítě táhne prázdné sáně nahoru → nasedne → gravitací zrychluje, trup reaguje na sklon → brzda botami nebo bezpečný dojezd → vstane → návrat po oddělené stezce | 2–5 jízd, stopy; 1–4 min; pokud není skutečný svah, pouze tažení saní A13 |
| A15 P0 | Stavba sněhuláka; rodič a dítě, volná plocha a sníh | Nabere a stlačí, kutálí koule s postupným růstem → dospělý pomůže s umístěním větších částí → dítě vloží doplňky → oba odstoupí a prohlédnou → odejdou | Perzistentní sněhulák s postupnými fázemi; 60–180 s; další pouze je-li volná kapacita |
| A16 P1 | Koulovačka; 2–4 děti, oddělená herní zóna | Nabírání sněhu → formování dlaněmi → krok a švih paže s vypuštěním ve správném frame → parabola koule → úhyb, reakce, mírné šplouchnutí; střídání rolí | Drobné stopy, rozšlapaný sníh; 30–100 s; bez nekonečné palby a zásahů do koní |
| A17 P1 | Sněhový anděl; volný měkký sníh | Dítě opatrně sedne a lehne → paže/nohy opisují oblouk po povrchu → zastaví, přes bok vstane s oporou → odstoupí | Otisk zůstane; 15–35 s |
| A18 P0 | Pozdrav a rozhovor; dva známí na cestě, volný kraj | Zpomalí → oční orientace/otočení → jednoduché gesto ruky, občasné pokývnutí → přirozená prodleva střídání gest → rozloučení a pokračování | Sociální potřeba poklesne; 5–25 s; nevytvářet dialogový text ani zvuk řeči nutně |
| A19 P0 | Procházka seniora; pohyb dle mobility | Vyjde na procházku s holí či bez, krátčí krok, případně pauza a pohled → navštíví souseda či se vrátí | 45–150 s; varianta hole má stabilní kontakt se zemí |
| A20 P1 | Návštěva; známý doma, validní dveře | Přijde k domu → zastaví mimo křídlo dveří, zaklepe → otevření, případně krátký pozdrav → vstoupí za zákryt → po 30–150 s vyjde a odchází | Sociální vazba; návštěva má odchod i návrat, dveře se po průchodu zavřou |
| A21 P1 | Cesta do kostela; povolený režim, spojitá stezka | Jednotlivci a malé skupiny vycházejí v rozptýlených časech, zdraví se, dojdou k validnímu zákrytu kostela → vnitřní pobyt → postupný návrat | Dočasně méně lidí venku; rozptýlit příchody, nikoli synchronizovat dav |
| A22 P2 | Věšení prádla; vhodné počasí, šňůra, koš | Přinese koš → vyjme textil → obouruč narovná, připevní → pokračuje → odnese koš | Prádlo zůstane a lehce vlaje, po čase se sesbírá; 45–100 s; nepouštět za silné vánice |
| A23 P1 | Odpočinek na lavičce; čistý sedák, rezervace | Omete sníh, pokud má odpovídající grafickou variantu → otočení, pomalé sednutí s kontaktem → drobné pohyby → vstávání a odchod | Sedák se změní, uvolní se rezervace; 30–120 s |
| A24 P2 | Lampář; soumrak, lampy s neaktivním světlem | Přijde s náčiním → sáhne k ovládání podle typu lampy bez nepřirozeného dosahu → světlo se postupně rozsvítí → pokračuje | Změna lampy unlit→lit; jednou za cyklus; pro trvale svítící lampu vypnout |
| A25 P2 | Koledníci; vánoční režim | 2–4 děti/dospělí jdou k validním dveřím → zastaví ve skupině → střídmě gestikulují → krátký pozdrav/předání drobnosti → pokračují | 2–4 návštěvy, 1–3 min; bez hlasitého opakovaného zvuku, nepouštět mimo sezónu |
| A26 P2 | Zdobení venkovního stromku; neozdobený přístupný smrk | Přinesou ozdoby → připevní vždy na dosažitelné větve s úchopem → odstoupí a pokračují → případné rozsvícení | Ozdoby přetrvají; 1–3 min; spustit nejvýše jednou na stav stromu |
| A27 P0 | Pes s majitelem; domácnost se psem | Vyjde, očichává, drží krok s majitelem → občas zastaví, majitel zpomalí → krátká hra nebo následování → návrat | Stopy, potřeba pohybu poklesne; 45–150 s; použij reálné vodítko podle potřeby; použij stávající model |
| A28 P1 | Samostatná kočka; kočičí trasa | Chůze s měkkým došlapem → vyskočí na přístupný nízký plot jen pokud je animace validní → zastaví, pozoruje → sestoupí/vrátí se | Krátké návštěvy 20–90 s; žádné levitování na zasněžené větvi |
| A29 P2 | Veverka; přístupný strom či okraj | Přiběhne, zastaví a pozoruje, hledá potravu → odběhne nebo leze po kmeni s kontinuální dráhou | 8–30 s; vzácné, držet mimo konfliktní trasu |
| A30 P0 | Obyčejná cesta; konkrétní domov/cíl | Chůze s rekvizitou dle potřeby, více variant, přirozené míjení, případný pozdrav, plynulý vstup | Bez teleportace, 20–90 s; nepotřebuje výrazné gesto |
| A31 P1 | Péče o dítě; šála/čepice, volná ruka | Rodič zastaví, přistoupí, přiměřeně poklekne, upraví oděv dítěte, vstane; dítě krátce počká | 5–20 s, snížená potřeba tepla a návrat ke společné činnosti |
| A32 P2 | Pozornost a pomoc sousedovi; dostupný partner/nářadí | Jeden nabídne pomoc gestem → převezme drobný náklad nebo sousední úsek úklidu → pracují bez kolize → rozloučí se | Dvě navazující úlohy se dokončí, 30–90 s |
| A33 P2 | Dětský obrázek ve sněhu; volná zóna | Dítě přiklekne, kreslí rukavicí/klacíkem, vstane a ukáže výsledek | Otisk přetrvá, 10–30 s |

## Vzácné události (nesmí působit jako gag každou minutu)
Intervaly jsou náhodná okna skutečného videa, jen pokud existují podmínky, ne záruka výskytu. Globálně max 1 vzácná událost, globální cooldown 120–240 s; individuální cooldown uvedený níže.
| ID | Událost | Podmínka + reakce | Interval min |
|---|---|---|---|
| R01 | Kočka ukradne rybu | existující ryba v dosažitelné poloze, kočka popadne a odejde; člověk si všimne později, bez honičky | 20–40 |
| R02 | Pes sebere rukavici | skutečně odložená rukavice, pes ji drží, majitel dojde a převezme ji | 15–30 |
| R03 | Dítě se překlopí se saněmi | měkký sníh, nízká rychlost, bez kolize; krátké posazení a návrat | 5–15 |
| R04 | Sníh sjede ze střechy | samostatná sněhová vrstva, volná plocha pod okapem, jemný sesuv | 10–25 |
| R05 | Veverka přeběhne cestu | jen je-li cesta volná | 5–15 |
| R06 | Druhý malý sněhulák | prvního již někdo dokončil, volné místo, dost sněhu | 20–40 |
| R07 | Sněhová koule zasáhne dospělého | blízký člen rodiny v herní zóně, jemná reakce, úsměv/gesto | 15–30 |
| R08 | Kůň se na chvíli zastaví | volná bezpečná cesta, vozka uklidní/počká, kůň pokračuje | 30–60 |
| R09 | Soused pomůže | existující práce a volné místo pro pomocníka, A32 | 10–20 |
| R10 | Koledníci | sezónní režim a vhodný čas, A25 | 20–40 |
| R11 | Srdce ve sněhu | volný sníh, A33 | 15–30 |
| R12 | Kočka pozoruje a zkusí chytit ptáka | existující zvířata, pták včas odletí, bez zranění | 10–25 |
| R13 | Drobné uklouznutí | kluzké místo, chodící postava, korekce paží a rovnováhy; bez pádu preferovaná varianta | 10–20 |

## Pravidla animací a zvuku
Při každé aktivitě zkontroluj těžiště a opěrné body, správný anatomický pivot, navazující fáze, stabilní úchop a orientaci, rekvizity před/za trupem dle směru. Nástroje mají vlastní kolizní/úchopové kotvy; akční efekt až v kontaktu. Všechny fyzikální kroky v jednotkách světa a přes projekci, ne podle pixelového posunu v každém FPS. Doplň hluk jen pokud existuje zvukový engine: lopata škrábne v kontaktu, tlumená chůze, kroky koně, vzdálené zvony; tiché, řídké, bez maskování ambientní hudby; žádné nelicencované zvukové assety.
