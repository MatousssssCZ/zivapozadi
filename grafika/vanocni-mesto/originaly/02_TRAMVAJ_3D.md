# Zadání pro Claude: opravdu hezká 3D tramvaj

## Požadovaný výsledek
Vymodeluj originální historickou elektrickou tramvaj inspirovanou středoevropským provozem první poloviny 20. století. Není požadována přesná replika konkrétního typu. Musí působit jako hodnotná malá modelářská miniatura, zároveň barevně zapadnout do ručně malované scény. Priorita: silueta a proporce, kvalitní modelace čel a oken, čitelné materiály, teplý interiér a přirozený pohyb. Nepřijímáme jako finále krabici s nalepenými okny.

## Návrhové proporce (ne historická technická data)
Délka přibližně 9 m, šířka 2.25 m, střecha asi 3.2 m nad kolejí, sběrač dle výšky troleje. Dvounápravové provedení, rozvor přibližně 3.2 m, kola o průměru asi 0.7 m. Pro tento fiktivní model výchozí rozchod 1 m; není požadováno dokazovat rozchod namalovaných kolejí v metrech. Poměr šířky kol, karoserie a tratě vizuálně kalibruj. Pokud malba fyzikálně nekonzistentní, uprav lokálně vedení kolejí nebo použij dokumentovanou mírnou stylizaci, nikoliv proměnlivý rozchod samotného modelu.

## Výtvarné řešení
- Spodní karoserie hluboká vínově červená, pás oken teplý krémový, střecha tlumeně šedozelená.
- Zaoblená čela s jemně zkosenými rohy; geometrie má skutečnou tloušťku a úzké oblé hrany.
- Dřevěné rámy oken a mosazné drobné prvky. Diskrétní linky oddělují lakované panely.
- Šedý kov podvozku a mírná patina u kol; horní část čistá a udržovaná.
- Snow caps pouze na horních plochách střechy a římsách, s nepravidelnými okraji; nikoli sníh na všech svislých stěnách.
- Přední kulatý světlomet, malé koncové svítilny, tabulka linky například 3. Text a číslo jako skutečný čitelný prvek; bez značek výrobce.
- Jemné nestejnoměrnosti nátěru, nízký lesk, žádný chromový zrcadlový vzhled ani přepálená bílá okna.

## Povinná geometrie
Samostatná karoserie, střecha s oblým profilem, čelní okna a sloupky, boční okna s hloubkou, vstupní plošiny, 2 sady dveří na každé boční straně pro obousměrné použití (otevírají se pouze na straně chodníku), schůdky a madla, podvozek, 2 nápravy a 4 kola, světlomet, zadní světla, střešní sběrač, jednoduchý interiér.

Interiér: podlaha, dřevěné lavice, přepážka řidiče, ovládací pult a teplá stropní světla. Skla musí dovolovat pohled dovnitř a současně mít jemný odlesk. Siluety několika cestujících, nikoli stejné tváře v každém okně. Řidič na aktuálně předním stanovišti. Hlavní interiérové části se nesmějí při pohybu kamery ztrácet.

Sběrač zvol jednoduchý dobově působící nůžkový nebo lyrový, rozhodnutí dodrž v celém modelu. Pozadí nemá spolehlivě připravené trolejové vedení: doplň subtilní vedení geometricky nad trať, včetně podpěr uchycených věrohodně; kontakt sběrače musí sedět. Nesmí sběrač sbírat proud z prázdného prostoru. V pilotu může být vedení diskrétní, ale musí být konzistentní.

## Struktura a animace
Kořen TramRoot je na úrovni temen kolejí ve středu rozvoru, jednotky metry. Při exportu dokumentuj osy a orientaci vpřed. Pojmenuj uzly smysluplně: Body, Roof, Wheel_FL/FR/RL/RR, Door_Left_Front atd., Collector, Interior, Driver, Headlamp, TailLights, SnowCaps.

Dveře mají vlastní pivoty a rozsah, otevření 1.5–2.5 s s měkkým rozjezdem. Stavový automat: approach, brake, stopped, doors_opening, alighting, boarding, doors_closing, depart, cruise. Bezpečnostní guard: pohyb jen pokud jsou dveře zavřené a prahy prázdné.

Kola rotují podle ujeté vzdálenosti s / r, nikoliv podle fps. Obě nápravy zůstávají pevně v karoserii; kvůli zatáčení neotáčej každé kolo jako u automobilu. Pohyb karoserie plyne z průběhu osy kolejí pod přední a zadní nápravou. Pro ostré namalované oblouky v dálce nejdříve ověř průjezd rozvoru.

Navržená rychlost 2.5–4.5 m/s, zrychlení kolem 0.3–0.5 m/s², obdobně mírné provozní brzdění. Jsou to estetické startovní parametry, ne simulátor konkrétního vozu. Brzdi s dostatečným předstihem, ideálně podle potřebné brzdné dráhy. Minimální velmi jemné odpružení; žádné houpání lodě. Cestující ani řidič neposkakují.

## Zapojení 3D do 2D
Použij skutečnou 3D tramvaj s perspektivní kamerou kalibrovanou k malbě. Otočení a velikost se přirozeně mění po trase, nesmí se pouze zvětšovat čelní sprite. Render může být živě nebo předpočítaný do snímků přesně této cesty, pokud to výkon vyžaduje; zdrojový 3D model musí zůstat dodaný a editovatelný. Předpočítaná varianta musí zachovat nezávislé dveře a cestující a nesmí být krátká opakovaná videosmyčka celé scény.

Malba má měkké osvětlení: používej velký měkký klíč a ambient, teplý interiér; kontakt s kolejí lehkým stínem. Zajisti průhledný render mimo tramvaj, správnou práci s alfa a barevným prostorem. Odlesk světlometu na zemi velmi jemný; žádný velký bílý kužel.

## Výstupy a přejímka modelu
Dodej zdrojový model/procedurální generátor pro použitý nástroj, přenosný GLB, materiály/textury, přehled hierarchie a animací. Pokud projekt používá jiný formát, doplň jej, neodstraň přenosný model.

Dodej 4 kontrolní obrázky: přední tříčtvrteční pohled, zadní tříčtvrteční, bok s otevřenými dveřmi, skutečné zasazení do scény. Zkontroluj i detailní pohled modelu: malé měřítko ve scéně nesmí sloužit k zakrytí nedodělané geometrie.

Výchozí rozpočet: blízký model cca 20–50 tisíc trojúhelníků, střední méně, dálkový výrazně zjednodušený. Jsou to orientační limity; konečné nastav až měřením, reportuj skutečné počty. Sdílej materiály a geometrii mezi soupravami. Tisíce individuálních světel nejsou potřeba.
