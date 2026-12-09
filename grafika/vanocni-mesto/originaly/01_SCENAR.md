# Scénář: Vánoční podvečer u katedrály

## Nálada a rytmus
Jedna nehybná kamera. Tlumená zimní malba, šedozelený podvečer, teplé výlohy, červené tramvaje. Žádné střihy, zoomy či prudké události. Výchozí délka exportu 60 minut; scéna musí fungovat i delší dobu. Většina lidí pouze přirozeně prochází. Výraznější drobný příběh maximálně jeden současně; rutinní chůze a tramvaj mohou pokračovat.

Výchozí hustota 12–18 lidí, bezpečnostní limit 24. Trasy, doby čekání a typy postav mají rozptyl. Náhodnost má seed a používá se při plánování událostí, nikoliv nově v každém snímku. Nový seed změní sled situací, stejný seed a čas reprodukují stejný obraz.

## Prostorová mapa
Souřadnice jsou normalizované: x=0 vlevo, y=0 nahoře; x=1 a y=1 vpravo dole. Následující oblasti jsou pracovní odhady podle masteru 1672 × 941, NE přesně ověřené navigační polygony. Claude je musí doladit nad obrazem a udržet mimo domy, plot, strom a keře.

| Zóna | Orientační oblast x / y | Dění |
|---|---|---|
| A — tramvajová ulice | 0.18–0.43 / 0.39–1.00 | Dvě oddělené jízdní dráhy podle namalovaných kolejí. Vozidla mění měřítko i natočení s perspektivou. |
| B — chodník u stromu | 0.26–0.47 / 0.44–0.81 | Hlavní proud chodců, čekání na tramvaj, pozorování stromu. Plot a strom se neprochází. |
| C — před obchody | 0.56–0.98 / 0.78–0.87 | Nákupy, rozhovory, člověk s pečivem, pekař. Nezakrývat dveře trvalou skupinkou. |
| D — pravé náměstí | 0.77–0.94 / 0.86–0.96 | Rodič s dítětem a sněhulák, venčení psa, občasná krátká zastávka. |
| E — levý park | 0.03–0.17 / 0.63–0.81 | Krátké pomalé procházky po volných místech u lavičky. Nevést lidi přes namalované keře. |
| F — přechod | 0.14–0.45 / 0.78–0.89 | Řízené přecházení přes ulici po pruzích, nikdy kolize s tramvají. |
| G — pravý okraj | dle skutečné masky porostu | Přirozený skrytý vstup a výstup chodců za stromem. |

Obchody: zelený dům vlevo je pekárna; prostřední okrový dům kavárna; pravý červený knihkupectví. Přiřazení je scénáristické — podle skutečně použitelných dveří nastav přesné vstupy. Katedrála je kulisa: její přístup je schovaný, neanimovat lidi skrz střechy domů. Městská ulice pokračuje mimo spodní okraj a za zatáčkou; to jsou přirozené vstupy vozidel.

## Běžný život
### Chodci
Jednotlivci 45 %, dvojice 25 %, dospělí s dítětem 15 %, starší lidé 10 %, lidé se psem 5 % jako výchozí váhy skupin. Umožni měnit v nastavení. Chůze v měřítku světa obvykle 0.7–1.3 m/s, pomalí 0.4–0.7 m/s; nejde o rychlost v pixelech. Náklad mění práci paží. Dvojice drží rozestup, nepohybují se jako dokonale synchronní kopie. Rozhovor má pohled na partnera, malé gesto, přenesení váhy a nepravidelnou pauzu.

Vstup → cesta → případná aktivita → cesta → výstup. Nesmí se spawnovat před očima. Při plné oblasti se příchod odloží. Trasy mají vyhýbání a rezervaci úzkých míst; překážky určuj na zemi, nikoliv podle celého obdélníku koruny stromu.

### Nákup v pekárně (C)
Zákazník přijde, zpomalí u dveří, otevře, vstoupí a zmizí až za prahem. Pobyt 25–70 s, poté vyjde s taškou nebo pečivem. Dveře nejsou připravený asset: nejdřív vytvoř přesně zarovnanou lokální masku dveří, otevřenou variantu a tmavší interiér. Pokud to nejde věrohodně, scénu dočasně vypni; nesmí člověk projít zavřenými dveřmi. Současně nejvýše jeden průchod dveřmi.

### Pekař odklízí sníh (C)
Přibližně po 8–15 minutách, jen pokud je na konkrétní ploše co uklízet. Vyjde s lopatou, 30–60 s provádí 3–6 krátkých záběrů a odnáší sníh na kraj. Ruce drží násadu, lopata neprochází tělem, trup i kolena se podílejí na práci. Při průchodu zákazníka uvolní cestu. Uklizené místo a hromádka zůstávají. Lokální sněhová vrstva musí být skutečně implementovaná; bez ní nespouštěj předstírané opakované odhrnování stejného místa.

### Rodič a dítě staví sněhuláka (D)
Jednou za hodinový běh, start náhodně mezi 6. a 18. minutou, pokud je místo volné. Příchod → společné válení koulí → rodič zvedne střední díl → dítě podá větvičky → dokončení obličeje → prohlédnutí → odchod. Celkem 3–5 min s pauzami. Dítě pomáhá menšími úkoly; velkou kouli zvedá dospělý. Sněhulák zůstává až do konce běhu. Žádné okamžité mizení a restart. Předem zajisti jednu volnou plochu a tři stavy rozestavěnosti.

### Pes (B, C, D)
Klidná chůze, občas zastavení 3–8 s u porostu. Člověk čeká a následně naváže krok, vodítko sleduje oba konce a nesmí protínat jiné postavy. Při pohledu na sněhuláka pes může natáhnout krk a očichat jej. Nevytvářet agresivní nebo hlučné situace.

### Setkání u stromu (B/C)
Dvě postavy se zastaví mimo proud chodců na 15–40 s, vymění 2–4 drobná gesta a odejdou různými směry. Během čekání nešlapou na místě. Dítě může na 4–8 s ukázat na hvězdu stromu.

### Levá lavička (E)
Lavička zůstává v pozadí. Posezení přidej až s lokální maskou opěradla a sedáku pro správné zakrytí nohou a těla; nevytvářej druhou lavičku. Do té doby pouze procházky a krátké zastavení poblíž. Starší člověk jde pomalu, s holí a přirozenou oporou, bez karikatury.

## Tramvaj jako hlavní událost
Vjezd z dálky → pozvolné přiblížení → brzdění před určeným místem na straně chodníku → úplné zastavení → otevření dveří → vystoupení 1–3 osob → nástup 0–3 osob → kontrola volného prahu → zavření → krátká prodleva → rozjezd → odjezd spodním okrajem.

Návrh intervalu 180–300 s, pobyt 15–25 s podle cestujících. Opačný směr 240–420 s, zpočátku pouze průjezd. Výchozí maximum 2 tramvaje ve scéně. Žádné těsné kolony jako v ilustračním náhledu. Přesná poloha neoznačené zastávky na B se určí až podle geometrie kolejí a dveří; nestavět nové přístřešky. Lidé čekají na chodníku, dveře se otevírají na bezpečnou stranu, nepřebíhají druhou kolej.

Přechod má rezervaci: pokud se vozidlo blíží příliš rychle na bezpečné zastavení, chodci čekají. Jakmile někdo přechází, vozidlo neprojede přes něj. Cestující stojí na zemi, pak stupínek, pak plošina, teprve poté jsou skryti v interiéru. Vozidlo nesmí odjet s člověkem ve dveřích.

## Vzácné příběhy
Výběr jednoho po 4–8 min, nejvýše jeden současně, stejný příběh ne častěji než po 15 min. Odlož při příjezdu tramvaje nebo obsazeném místě.
- Rukavice: při přerovnání nákupu spadne, druhý člověk ji zvedne a předá. Musí existovat viditelný předmět od pádu do předání.
- Mávání: dítě u chodníku zamává, cestující v tramvaji opětuje gesto, pouze když je skutečně viditelný.
- Fotografie: pár před stromem podá malý dobový fotoaparát kolemjdoucímu, krátce zapózuje a převezme přístroj zpět. Bez blesku.
- Rozsvícení jednoho okna: samostatná maska interiéru, pomalá změna 1–2 s, malá silueta zatáhne závěs, stav zůstane několik minut.

## Ukázkový prvních 12 minut — není pevná smyčka
0:00 několik lidí již uvěřitelně prochází; 0:40 první setkání; 1:30 první tramvaj; 2:00 vystoupení a nákup; 3:20 pes očichá okraj porostu; 4:30 plynulý běžný provoz; 5:20 protijedoucí tramvaj; 6:40 vzácný příběh; 8:00 rodina může zahájit sněhuláka; 9:30 další příjezd; 11:00 pekař pouze podle obsazenosti a stavu sněhu. Scheduler tyto události časově rozvolní a zkontroluje podmínky.

## Zvuk a prostředí
Tiché kroky, tlumený valivý zvuk tramvaje, nenápadný zvonek při odjezdu jen občas, dveře obchodu, velmi jemný městský ruch. Hudba jako samostatná volitelná stopa; balíček ji neobsahuje. Žádné náhlé špičky a hlasité rozhovory. Vločky 3 hloubkové vrstvy s jednotným směrem větru, bez velkých bílých skvrn. Světla stromu klidná, žádné blikání celého obrazu. Pro pilot vynechat auta a další nové aktivity.
