# Systém skutečně živé vesničky

## 1. Koncept
Historicky laděný český venkov cca 1920–1940 (volitelné výtvarné zasazení, nikoli zaručená historická rekonstrukce). Žádné současné telefony, auta, moderní reklamy nebo oblečení. Scéna musí fungovat jako obraz, ne přeplněná hra. Vyvolat pocit, že dění pokračuje, i když se divák nedívá.

## 2. Obyvatelstvo
Výchozí model 28 rezidentů, sedm domácností + samostatný návštěvník pošťák a podle dostupnosti cest další hosté. Čtyři velké viditelné chalupy, několik vzdálených domů a zázemí mimo rám. Nevnucuj vstup do namalovaného okna nebo slepé stěny. Viditelný vchod má validovanou kotvu a chodník; jinak scénu opustí za domem nebo mimo rám. Všechny obytné budovy mají virtuální interiér; není nutné renderovat.

| Domácnost | Lidé | Denní role (příklady) |
|---|---:|---|
| A, velká chalupa vlevo | 5 | dva dospělí, dvě děti, senior; dřevo, odhrnování, hra, pes |
| B, menší dům vlevo vzadu | 3 | dospělý a dva senioři; procházka, krmítko, návštěvy, kočka |
| C, dům vpravo u cesty | 4 | dva dospělí a dvě děti; sáňky, drobný nákup, návštěvy |
| D, zdobená chalupa vpravo | 4 | dva dospělí, senior, dítě; obchod/pekařství pouze po doplnění identifikace a vstupu |
| E, hospodářství mimo rám | 5 | dva dospělí, senior, dvě děti; slepice, seno, kůň, saně |
| F, chalupa u kostela | 3 | dva dospělí a senior; práce kolem kostela, procházky |
| G, vzdálený dům/mimo rám | 4 | dva dospělí, dvě děti; návštěvy, společné radovánky |
| **Celkem** | **28** | stálí rezidenti; hosté nad rámec populace |

Jednotlivcům přiřaď personId, householdId, věkový typ, vzhledSeed, výšku, oblečení, dominantní ruku, mobilitu, role, preferované aktivity a vztahy. Role neomezuj stereotypně podle pohlaví; i ženy nosí dřevo, muži pečují o děti. Starší mohou být zdatní. Stav indoor/outdoor/offscreen je logický, nezakládej nové ID při každém výstupu. Zvířata obdobně. Všechny objekty sdílejí čas a události.

## 3. Utility plánovač
Každý agent má cíle: teplo/dřevo, údržba chodníku, voda, zásoby, péče o zvíře, pošta, sociální potřeba, venkovní hra, návrat domů. Stačí levné skalární hodnoty 0–1 a deadline, žádná simulace těžké ekonomiky. Pro každou vhodnou aktivitu nejprve ověř preconditions: role, místo dostupné, rekvizity a volná kapacita, počasí, obsazenost a cooldown. Poté score = vážená potřeba + preference + časová vhodnost + situační příležitost − vzdálenost − únava − penalizace nedávného opakování. Přidej malý deterministický jitter. Rozhodnutí přibližně 4–10 Hz distribuovaně a jen u aktivních/volných agentů, u indoor stačí řídká kontrola. Žádné losování každého frame. Neodvolávej rozběhnutou bezpečnou aktivitu jen proto, že jiná získala o něco vyšší skóre. Použij minimální závazek, přerušení jen při smysluplném důvodu (počasí, čas návratu, překážka, nedostupný partner).

### Životní cyklus aktivity
Propose → reserve (atomicky místo, rekvizity, partner, kapacitu venku) → approach → align → prepare → work (subfáze a omezené opakování) → finish/commit → clean up → next destination → release. Při timeoutu uvolnit vše, bezpečně odložit nástroj, dokončit krok, přejít na fallback, ne teleportovat. Při společné aktivitě leader získá souhlas účastníků; každý má samostatnou pózu a role, nesmí současně patřit do druhé aktivity. Změny zdrojů commituj na konkrétních animačních eventech, idempotentně (např. poleno se rozdělí až při kontaktu sekery). Save/restore zachová fázi a event ID.

### Rezervace a navigace
Místa mají capacity, approach point, interaction anchors, valid depth, occupancy footprint, clearance a allowedActivities. Rezervace má owner, expiresAt, token a heartbeat. Uvolni při dokončení/selhání a při přechodu scény. Zabraň deadlocku skupinovou atomickou rezervací nebo jednotným pořadím zdrojů. Pokud aktivita potřebuje více lidí, počítej je do venkovního limitu ještě před odchodem. Vstupy mimo rám a hosté limit nesmějí obcházet. Míjení: laterální odstup na široké cestě, zpomalení, čekání nebo jedna řada; nikoli průnik. Dítě nikdy nesjede do průjezdu koně. Bezpečné místo pro práci s nářadím oddělené od hry.

## 4. Stav světa a vztahy
| Objekt | Sledovaný stav | Aktualizace a reakce |
|---|---|---|
| Domácnost | woodStock, waterStock, foodStock, warmth, indoorMembers | spotřeba v čase; nedostatek vyvolá zásobování |
| Dřevo | rawLogs, splitLogs, carriedBundle, chopBlock | poleno, rozštípnutí, převoz, hromada se zmenšuje/zvětšuje |
| Sníh | hrubá mapa výšky/coverage, piles, tracks | sněžení pokrývá plochy, lopata přemístí sníh, stopy postupně překrývá nový sníh |
| Sněhulák | jednotlivé koule, doplňky, hotový stav, decay | přetrvá několik scénových hodin/déle dle nastavení; nové stavět jen v dostupné zóně |
| Krmítko | seedLevel, occupancy, visitors | člověk doplní, ptáci sezobávají; prázdné omezuje návštěvy |
| Zvíře | poloha, domov, hunger, vybraný cíl | krmení, samostatné procházky, návrat |
| Studna/obchod | zásoba/otevřeno, fronta, obsazení | návštěva, výměna rekvizity, návrat |
| Dveře | closed/opening/open/closing, occlusion | změna při příchodu/odchodu, žádná samovolná teleportace |
| Okna/komín | level světla, heat output, smoke intensity | pozvolná změna dle denní doby, obsazenosti a tepla |
| Saně | driver/horse/cargo, rezervace a stopa | vykládka po dávkách, prázdné či částečně naložené se vrací |

Zdroje jsou omezené; replenishment musí mít vysvětlení (např. přívoz dřeva zvenčí nebo skrytý doplněk během pobytu mimo záběr). Ztráty/spotřebu lze aproximovat. U dlouhého exportu omez počet fyzických stop, částic a perzistentních objektů; použij akumulační texturu a pool, nemaž divákovi sněhuláka před očima. Stopy se objevují ve fázi kontaktu nohy či lyžiny, nikoliv před ní.

## 5. Čas a režie
Odděl simulationTime (pevný krok), routineClock (denní režim) a lightingClock (vizuální vzhled). Výchozí volba pro relax video: vizuálně konstantní zimní den a flexibilní odpolední režim s překryvem běžné práce. Plný denní cyklus volitelný (např. 24 scénových hodin/120 minut videa), aktivity animuj normální rychlostí nezávisle na zrychlení denních hodin; nezačínej nesplnitelnou dlouhou činnost před uzavřením místa. Režim lockedTime nezakáže cooldown či pohyb; preference času zůstávají pevné, potřeby se dál mění.

| Režim | Preferované činnosti |
|---|---|
| 06–08 | topení, sníh, krmení, voda |
| 08–11 | dřevo, nákup, pošta, rozvoz, hospodářství |
| 11–13 | návrat domů, méně osob, ptáci |
| 13–16 | práce podle potřeb, sněhulák, sáňky, hry, návštěvy |
| 16–18 | zásoby na večer, lampář (pokud odpovídá scéně), návrat dětí |
| 18–21 | návštěvy, koledy pouze v sezónním režimu, klid |
| 21–06 | téměř žádní lidé, zvířata, postupné zhasínání |

Přirozený seedovaný výběr s různými délkami, ne časový scénář opakovaný po pěti minutách. Nastav lokální kapacity: hlavní cesta max 4–6 lidí plus průjezd podle šířky; pracovní stanoviště 1–2; hry 2–4; vzácné události max 1. Ponech 15–30 % času klidnější okna. Žádná povinnost splnit všechny činnosti během jedné minuty. U dlouhé scény drž přibližně 6–10 venku (max 14) a 2–4 souběžné účelné činnosti, adaptivně nižší v noci.

## 6. Editor
Přidej tab nebo sekci existujícího editoru: cílová populace, viditelnost a strop, hustota hostů a skupin, váhy typů chodců, váhy konkrétních aktivit a jejich enable, rychlost animace, délka/cooldown a max souběh, aktivita zvířat, vzácné situace, denní režim, rychlost hodin, zamknutí světla, počasí, seed, persistence. Zóny a vchody editovatelné jako body/polygony, hloubkové kotvy, masky. Přidat náhled debug (aktuální cíl, role, stav, rezervace, path, planted feet, z-order, stav zdrojů a log selhání). Tato UI nesmí být vidět v exportu. Uložení konfigurace zpětně kompatibilní. Absence nového bloku = původní chování ostatních scén.

Nabídni preset klidný (4–7 venku), běžný (6–10), živý (9–14), všechny s nepřekročitelnými kapacitami a možností jemného uživatelského nastavení. Váhy nejsou procentem lidí a nepřepisují logické podmínky. Zakázanou aktivitu nelze vybrat; právě běžící ji může dokončit nebo bezpečně ukončit. Pokud žádná dostupná aktivita, postava jde domů, čeká nebo se projde. Nová scéna nemá zatěžovat původní projekty.
