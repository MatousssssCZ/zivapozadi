# Grafické podklady a seznam potřebných assetů
## Existující
Všechny původní PNG jsou beze změny v assets/: village_background (1448×1086 RGB), lamp, deciduous_tree, spruce (1024×1536 RGBA), bench, fence (1448×1086 RGBA). Zkontroluj alfa kanál, průsvitné hrany, ground anchor a skutečný bounding box před škálováním. Osvětlení vychází z denní scény; pro soumrak použij samostatné světelné vrstvy a barevnou korekci, nikoli libovolné přebarvení na modro.

## Retuše a masky před produkcí
- Čistá verze pozadí bez pěti namalovaných postav v oblasti přibližně x 780–950, y 410–545 px (včetně jejich saní), zachovat cestu a texturu sněhu. Přesná maska podle pixelů, při retuši neměnit domy.
- Samostatný kouř a čisté komíny: odstranit namalované kouřové obláčky jen u komínů, kde chceme simulovat kouř; nekreslit dva najednou.
- Oddělit krycí masky skutečných plotů před chalupami, hran domů a stromů, které protínají navigační koridor. Okluze podle ground anchor a segmentů.
- Dveře: otevřená/zavřená vrstva stejné geometrie, tmavý otvor interiéru pod ní. Pouze tam, kde existuje uvěřitelný přístup. Dveřní animace s pivotem pantu a maskou fasády.
- Světelná okna: světlo jako maska, možnost zhasnutí bez ztráty struktury oken. Lampa podobně; původní asset už má světlo, pro lampáře potřebná verze bez světla.
- Lavička: sedák pod sněhem, čistý sedák; odmetení po částech, pokud je připravená maska.
- Plochy sněhu pro odhrnování: čistý podklad chodníku, maska sněhu, akumulační vrstva stop a závějí. Neodhalovat náhodné neexistující chodníky.
- Kalibrovat samostatné rekvizity před validací zón. Chybějící assety níže jsou požadavky pro další grafickou tvorbu, nikoliv součást souboru.

## Nové prvky (pokud už dostupné, adaptovat)
| Priorita | Prvek | Varianty/vrstvy | Aktivity |
|---|---|---|---|
| P0 | lopata, koště | dřevěná násada, samostatná hlava, grip u obou rukou | A01, A04 |
| P0 | polena, hromada, košík | celé/rozštípnuté, přenosná dávka, stav zásoby | A02, A03 |
| P0 | sněhové koule, mrkev, uhlíky, větve, čepice | různé velikosti, perzistentní sněhulák po částech | A15–17 |
| P0 | krmítko | stojan, střecha, zásyp a prázdná/plná vrstva; maska | A11 |
| P0 | pes, ptáci | původní vektorové rigy, variabilita vzhledu; adaptovat | A11, A27 |
| P1 | špalek a sekera | špalek s polenem; úchop, kontakt; oddělené části | A03 |
| P1 | studna a vědro | klika/vrátek nebo pumpa; prázdné/plné vědro | A05 |
| P1 | nákupní košík, taška, poštovní brašna a obálky | prázdná/plná varianta, ruka s úchopem | A06, A07 |
| P1 | dřevěné dětské sáňky | 4–8 směrů nebo parametrický vektorový pohled, provaz zvlášť, sedák a průhledy | A13, A14 |
| P1 | kůň, postroj, koňské saně, náklad | existující modely, úchyty, náklad po kusech, skutečné lyžiny | A08, A10 |
| P1 | kurník, slepice, zrní, seno | dveře, nádobka, individuální rig/animace | A09, A10 |
| P1 | kočka, hůl | existující rig a nová venkovská paleta, hůl s kotvou špičky | A19, A28 |
| P2 | lucernářské náčiní, prádlo a šňůra, ozdoby, ryba, rukavice, veverka | oddělené vrstvy, úchopy, směr, stavové varianty | A22, A24–26, A29, R01–02 |
| P2 | dynamické vrstvy komínů, stromů a oblohy | čisté vrstvy + malé změny v čase, žádný parallax mimo statickou kameru | prostředí |

Postavy: původní vektorové rigy, min. osm vzhledových presetů dle původního zadání. Zimní kabáty, šátky, šály, čepice, boty; žádná konkrétní známá postava. Tvarově zřetelné i ve vzdálené vrstvě bez přeplácaných detailů. Udrž jednotnou šířku obrysů, měkké malované povrchy, tlumenou paletu. Stejná identita po návratu z domu. Vektorové rekvizity dělej vizuálně soudržné; zjevně ploché placeholdery nenasazuj do finálního exportu. U nových malovaných assetů předávej PNG s průhledností, plným rozsahem objektu, stejné osvětlení, bez textu, bez pozadí; samostatný boční/přední pohled jen dle skutečné potřeby.

Historická inspirace je návrhová, nikoli přesný etnografický dokument. Nevytvářej kopie Ladových ilustrací ani konkrétních známých postav. Při komerčním publikování prověř finální podobnost a licence použitých zvuků.
