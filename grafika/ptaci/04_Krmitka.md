# Krmítka jako součást živé scény

V editoru přidej objekt Krmítko. Autor může na zahradu postavit dřevěný domek nebo na vybranou větev zavěsit zásobník či kovový košík. Každý objekt má vlastní zásobu potravy, obsazenost a polohu. Samotné přidání krmítka nevytváří ptáky; dostupní ptáci v okolí je nově mohou zvolit jako cíl.

| Objekt | Přístup | Typická krátká návštěva |
|---|---|---|
| Dřevěný domek | Dva okraje tácku. Při editaci lze přepnout směs zrní na slunečnici. | Vrabec dosedne na hranu, nakloní se dovnitř, několikrát zobne a uvolní místo. Další může čekat v živém plotě. |
| Závěsný zásobník | Dvě bidélka u otvorů v různých výškách. | Koňadra na bidélku vytáhne slunečnicové semeno, otočí se a odletí s ním na volnou větev. Vrabec může u otvoru chvíli zůstat. |
| Drátěný košík | Dva úchyty na mřížce, přitahuj hlavně koňadry. | Koňadra přiletí z boku, zachytí se prsty drátu a s nakloněným tělem vyzobává tuk mezi pruty. Občas přehmátne. |

**Plocha pod krmítkem** je samostatná. Při manipulaci se zrním může spadnout jednotlivé semeno. Holub je může sezobnout po dopadu na průchozí plochu. Skořápka má nulovou potravní hodnotu. Kos využije dostupný kousek ovoce na zemi, pokud ho autor umístil. Rorýs krmítka jako cíl zcela vynechá. Výběr potravy pro druhy vychází z doporučení ČSO. [ČSO – zimní přikrmování ptáků](https://www.birdlife.cz/zimni-prikrmovani-ptaku/)

## Model a vrstvení

Všechny tři SVG používají plátno 160 × 160. Soubor typy.json udává pivot pro umístění a dvojice feet/beak pro každý slot ve stejných jednotkách. Zohledni velikost ptáka a orientuj jej zobákem dovnitř. Dolaď vzdálenost zobáku pohybem hlavy a krku. Pokud na cíl nedosáhne, přesuň oporu po hraně nebo vyber jiný cíl. Pro košík použij svislý úchop. U dvojice slotů kontroluj kromě rezervace i překryv těl, zvláště u malého modelu v popředí.

SVG má vrstvy back, food, front a snow. V domku vlož návštěvníka za přední hranu, venkovní část ocasu zůstane čitelná. U košíku se tělo drží před drátem na viditelné straně. Sníh na stříšce zapínej podle místní pokrývky. Výšku hladiny zrní v zásobníku měň ořezem vrstvy food od horního okraje. V košíku zmenšuj právě dostupnou kouli, po jejím spotřebování přesuň další do spodní polohy a přepočti dosažitelné cíle. Prázdný tácek i košík ukrývají vrstvu food. Závěsný model může po dosednutí slabě zakývat; celý objekt, sedící pták i úchyty sdílejí tutéž transformaci kolem závěsu. Domek na sloupku zůstává pevný.

## Chování a roční období

V zimě zvyš relativní přitažlivost naplněného krmítka oproti zasněžené půdě. Na jaře ji postupně sniž s růstem dostupnosti přirozené potravy. V létě výchozí scéna ponechá krmítko prázdné, ptáci pokračují ve sběru v korunách nebo na zemi. Na podzim může autor znovu nastavit zásobu. Jsou to předvolby pro animaci; změna sezóny v probíhající scéně nepřidá zrní do prázdného objektu.

Návštěva začíná na blízké větvi, hraně nebo průletem. Rezervuj volný slot, ověř volný přílet i výlet a přistaň. Následuje krátké rozhlédnutí a teprve potom kontakt zobáku s potravou. V okamžiku úspěšného kontaktu odeber jednu porci právě jednou, také při přerušení během exportu. U slunečnice v zobáku zachovej tutéž porci až do otevření na větvi. Při vyrušení uvolni slot v okamžiku odlepení chodidel. Pokud je zásoba prázdná, připusť občasnou krátkou kontrolu a pak prodluž interval návratu. Když jsou místa plná, další pták buď vyčká na skutečné větvi, nebo pokračuje jinam.

## Nastavení a ověření

Editor nabídne typ, umístění, výchozí naplnění 0–100 %, vhodnou potravu, volbu „Doplnit zásobu“ a volitelnou plochu pro spadlá semena. Respektuj globální hustotu i vypnuté druhy. U závěsné verze svaž pivot s ručně určeným bodem na větvi; při odstranění větve korektně zruš rozpracovaná přistání. Uchovej počáteční zásobu v nastavení scény, zbývající zásobu v běžící simulaci. Opakovaný export ze stejného seedu začíná se stejným naplněním.

1. V prosinci umísti tubus vedle větve a sleduj přenos semene od otvoru až na větev. Prsty při zakývání nekloužou.
2. Do domku vlož poslední porci a nech přiletět dva vrabce. Potravu získá jediný, druhý může odletět bez sousta.
3. U košíku pták udrží boční úchop a zobák dosáhne k viditelné kouli. Po vyprázdnění nevznikají další sousta.
4. Odeber objekt během plánování příletu i v okamžiku dosednutí. Pták plynule odletí, rezervace i odkaz na zaniklý úchyt se vyčistí.
5. Při nulové hustotě, ve staré scéně bez krmítka a při opakovaném exportu ověř počet ptáků, stav zásob a reprodukovatelnost. Na scéně bez označené země spadlé semeno nevytvoří nový přistávací bod.
