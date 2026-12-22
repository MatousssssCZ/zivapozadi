# Zadání pro Claude Code: živá česká zimní vesnička

## 1. Úkol a postup
Implementuj novou scénu do existující aplikace živých pozadí. Prioritou je přirozený pohyb, estetická soudržnost a rychlý dlouhý offline render pro YouTube. Nevytvářej druhý engine a nepřepisuj fungující funkce. Nejprve prozkoumej repository, dokumentaci, stávající modely lidí/zvířat, aktivity, editor, formát scén, časovou osu, export a profilování. Identifikuj, co lze převzít, co upravit a co chybí. Poté implementuj po malých ověřitelných krocích. Zachovej ostatní scény a kompatibilitu uložených nastavení. Neprohlašuj implementaci za hotovou bez testů.

Vstupy: assets/, scene_config.json a ANIMACE.md. Hodnoty jsou startovní návrhy, uprav dle skutečného měřítka a architektury projektu. Vytvoř novou variantu vzhledu postav, nikoliv globální změnu všech existujících postav.

## 2. Výtvarný styl a modely
Vytvoř vlastní vektorové 2D postavy s jemnou malovanou texturou, oblými siluetami, tlumenou okrovou, vínovou, tmavozelenou, šedomodrou a hnědou. Neimituj konkrétní známé postavy nebo kompozice. Tradiční venkovské zimní oblečení, bez moderních log, neonů a sportovních bund. Matné materiály, čitelný obrys tmavě hnědý/uhlíkový, nikoliv čistě černý na všem. Sněhová modrá ve stínech; světlo sjednoť s podkladem. Neaplikuj zrno nezávislé v každém snímku. Texturu případně předpeč a připoj k příslušné části těla.

Proporce jako start: dospělý 5,5–6,5 výšky hlavy; dítě 4–5,5 podle věku. Postavy nemají být karikaturou s přehnanými hlavami ani moderními realistickými avatary. Starší postava může mít lehce předkloněný trup, nikoliv automaticky extrémní hrb. Obličeje jednoduché, ve vzdálených plánech jen několik tahů. Účesy a pokrývky hlavy obměňuj. Každý člověk má stabilní identitu, oblečení se nemění mezi snímky.

Připrav minimálně 8 vzhledových presetů: dospělý muž v kabátu, žena v delším kabátu, žena v šátku a sukni, starší muž, starší žena, malé dítě, školák, venkovský pracovník. Využij společnou kostru, ale odliš délku končetin, šířku trupu, proporce a držení těla. Barevné varianty nesmí být jediným rozdílem. Nabídni nejméně 4 střihy kabátu, 4 typy čepic/šátků, 3 typy bot a 3 délky šály; kompatibilitu definuj pravidly (např. šátek místo čepice).

## 3. Kostra a orientace
Hierarchie: root (kontakt se zemí) → pelvis → spine/chest → neck/head; ramena → upperArm → forearm → hand; kyčle → thigh → shin → foot/toe. Přidej attachment body pro rekvizity a volné části oděvu. Kresli celé tvary segmentů s překryvem v kloubech, aby se neobjevovaly mezery. Dlouhé kabáty/sukně musí mít vlastní deformaci a nesmějí odhalovat nesmyslně rozpojené nohy. Zadní a přední končetiny řaď podle orientace.

Preferuj 8 směrů pohledu (N, NE, E, SE, S, SW, W, NW), minimálně přední, zadní, boční a šikmé varianty. Zrcadlení povol pouze při správném zachování ruky s rekvizitou, asymetrických detailů a světla. Směr pohledu odvoď z tangenty trasy s hysterezí; změny směru řeš otočením a přechodem, nikoli náhlým překlápěním každý snímek. Pro ruce/nohy použij existující IK nebo ekvivalentní dvoučlánkovou kinematiku s limity. U vzdálených postav lze použít zjednodušené předpočítané pózy.

## 4. Pohyb
Simulace v pevném kroku (např. 60 Hz), renderer interpoluje. Čas neodvozuj od rychlosti stroje; export při 30 FPS a 60 FPS musí zachovat stejné události a trasu pro stejný seed a čas. Rychlost, délku kroku a kadenci provázat: v = délka jednoho kroku × kroky za sekundu. Žádné posouvání postavy konstantní rychlostí nezávisle na chůzi. Stojná noha je ukotvena ve světovém bodě, švihová noha se přesouvá k příštímu kontaktu; IK řeší pánev a omezení dosahu. V měkkém sněhu lehce zvedni špičku, zkrať krok a přidej jemný předklon. U běžné chůze se střídá opora, přenos těžiště a švih protilehlé paže. Našlapování přizpůsob sněhu, žádné zbytečné vysoké kopání.

Přechody idle↔walk a změny tempa s plynulou akcelerací, orientačně 0,4–0,9 s. Zastavení dokonči do stabilní opory; neztuhni uprostřed kroku. Drobné pohyby hlavy, dýchání a oděvu používej s nízkou amplitudou. Při interakci omez volnou animaci ruky, která drží rekvizitu. Rekvizity se pohybují spolu s gripem, ne nezávisle.

## 5. Perspektiva a scéna
Podklad má 1448 × 1086. Použij normalizované souřadnice x,y (0–1) a ground anchor u chodidel. Cesty a zóny nejprve vizuálně ověř v editoru proti obrázku. Trasu vedoucí od dolního pravého okraje přes střed až ke kostelu rozděl na hloubkové úseky s plynulou změnou měřítka. Výška postavy v pixelech se určuje lokální funkcí perspektivy a skutečnou výškou postavy; ne jen y, protože kostel leží na kopci. Výchozí kotvy viz JSON. Kalibruj podle dveří a oken, ne podle fixní výšky náhodné postavy. Pohyb po křivce parametrizuj podle délky oblouku a lokálního měřítka. Zákaz chůze skrz domy, ploty, kmeny a sněhové překážky. Přechody mezi trasami musí být spojité.

Vlož samostatný strom, smrk, lampu, lavičku a plot jako depth-sortované objekty. Jejich pozice jsou pouze kandidáti. Každý má ground anchor, footprint pro navigaci a samostatnou alfa siluetu pro překrytí. Pokud je člověk za objektem, kresli ho dříve, pokud před ním, později. U dlouhého plotu a nepravidelných objektů rozděl sortovací segmenty nebo masky podle potřeby. Průhledné otvory mezi větvemi či plaňkami musí ukazovat postavu za objektem. Stíny pod postavou velmi jemné a měřítkově odpovídající. Dynamický sníh může mít zadní i přední vrstvu.

## 6. Chování a režie
Hierarchický stavový automat: spawn/offscreen → walk → optional idle/action → walk → exit/despawn. Interakční stav má rezervaci prostoru/rekvizity, příchod, zarovnání, akci, ukončení a uvolnění. Zablokované interakce se po timeoutu bezpečně ukončí. Pro páry udržuj rozestup a společnou rychlost, děti se mohou mírně vzdálit a vrátit. Nikdo nezmizí viditelně uprostřed cesty. Vstupy/výstupy mimo obraz nebo za skutečným překrytím. Nevyžaduj, aby každá trasa končila u dveří, pokud nemáme variantu otevřených dveří.

Výchozí hustota 6–10 současně viditelných lidí, max 14; většina ve středním plánu. Páry a rodiny se počítají po jednotlivcích. Rozestupy a míjení řeš lokálním vyhýbáním bez trhavých změn; zastavení je lepší než průchod skrz druhou postavu. Typy aktivit nastav jako relativní váhy; nejde o povinnost mít všechny současně. Výrazné události nejvýše jedna současně, cooldown 60–180 s. Jednotlivec má vlastní cooldown a nepoužívá stejnou mikrogeste stále dokola. Nepřidávej chaotické sprinty nebo komické pády do každé smyčky. Uživatel nastavuje hustotu variant samostatně, nikoli jen pevný scénář.

## 7. Nastavení aplikace
Rozšiř existující editor: celková hustota, maximální počet lidí, poměr věkových skupin, váhy variant s rekvizitami, rychlostní násobič, intenzita mikrogeste, četnost vzácných událostí, seed, zapnutí aktivit, trasy a zóny, kotvy měřítka, hloubkové kotvy objektů. Přidej debug režim pro footprinty, navigaci, ground anchors, foot locks, ID postav, aktuální stav a z-order. Změny uložit do stávajícího formátu scén. V UI označ hodnoty, které nejsou procenta, ale váhy.

## 8. Výkon a export
Neprováděj komplikované vektorové překreslení stejného oblečení v každém snímku; cache statické části, předpočítej pózy dle možností rendereru, sdílej atlas materiálů a geometrii. LOD podle skutečné velikosti: vzdálené postavy pod cca 35 px bez detailní mimiky; střední 35–100 px; větší plná animace. Hranice s hysterezí, vizuálně bez skoku. AI rozhodování může běžet např. 4–10 Hz, animace plynule. Omez alokace, používej pooly pouze pokud profiler ukáže užitek. Nevytvářej nové náhodné textury na každý frame. Offscreen render bez náhledu, pokud stávající engine umožňuje. Neměň kvalitu exportu potichu.

## 9. Akceptační testy
- Natoč 60–120 s ukázku v nativním 4:3 a skutečné velikosti postav; zkontroluj všech 8 presetů a směry. Pro YouTube 16:9 vyžaduje rozšíření kompozice nebo vědomý ořez po kontrole, nikoliv stretch.
- Ve 100 krocích každého typu zkontroluj kontakt chodidla; cíl drift stojné nohy do 2 px při výšce postavy 100 px (přiměřeně škálovat); žádné zjevné průniky, obrácená kolena nebo rozpojené klouby.
- Nejméně 20 průchodů před/za každým objektem; správné zakrytí i při změně směru.
- Zkontroluj držení tašky, tah saní, hůl a skupiny; při interakcích nevypadává rekvizita z ruky.
- Simuluj 60 minut: žádné uvázlé postavy, viditelný teleport, rostoucí počet entit, nekonečné rezervace, opakování identické krátké smyčky.
- Stejný seed a čas → shodný stav simulace při opakovaném exportu a různých FPS. Ověř v toleranci dané enginem.
- Změř výkon před/po na stejném stroji, rozlišení, FPS a scéně. Reportuj ms/frame, čas na export minuty, paměť, případné bottlenecky. Cíl bez zbytečných regresí; neslibuj konkrétní zrychlení bez měření.
- Regresní test původních scén. Výsledkem musí být seznam změněných souborů, návod nastavení, screenshoty nebo klip, výsledky testů a zbývající nedostatky.

## 10. Pořadí implementace
P0: audit + čistý podklad + perspektiva + 2 postavy s kvalitní chůzí a depth sortingem. P1: 8 presetů, směry, varianty chůze, hustota a stabilní spawn. P2: rekvizity, páry, gesta a zóny. P3: využití stávajících aktivit (sněhulák, odhrnování, psi, ptáci, případně koňské sáně) a profilování. Než přidáš další množství obsahu, oprav viditelné vady chůze a kompozice.
