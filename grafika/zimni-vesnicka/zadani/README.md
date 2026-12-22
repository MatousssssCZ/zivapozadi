# Živá česká zimní vesnička – kompletní předávací balíček v2
**Projekt:** Živá pozadí • **Určeno:** Claude Code • **Datum:** 22. 12. 2026

Cílem je vybudovat v existující aplikaci dlouhodobě živý obraz: obyvatelé mají stále stejné domovy, chodí za konkrétním účelem, vykonávají vícefázové každodenní činnosti, reagují na ostatní a zanechávají viditelné stopy své práce. Nejde o nový herní engine, ani o náhodný dav chodců. Přednost mají kvalita animací a poetická atmosféra před množstvím efektů.

## Předání
1. Rozbal kompletní ZIP do pracovní složky dostupné Claude Code.
2. Vlož mu obsah souboru **CLAUDE_PROMPT.md** (nový hlavní vstup) a odkaž na tuto složku.
3. Nech ho začít auditem stávajících aktivit a rendereru; žádné funkce neimplementovat duplicitně.
4. Nejprve ověř funkční výřez scény s odhrnováním, dřevem, dětskou hrou a obyčejnou cestou mezi domy. Poté postupně rozšiřuj aktivity.
5. Posuzuj výsledek na celé obrazovce a ve skutečné velikosti postav, včetně dlouhého exportu, nikoli jen krátkých izolovaných klipů.

## Obsah
- CLAUDE_PROMPT.md — sjednocené hlavní zadání a priority implementace.
- SIMULACE_VESNICE.md — architektura, domácnosti, čas, rozhodování, stav světa, koordinace.
- KATALOG_CINNOSTI.md — praktické vícefázové činnosti, animace, rekvizity, podmínky, výsledky.
- SCENAR_A_PERSPEKTIVA.md — režie konkrétního obrazu, zóny, trasy, ilustrativní vývoj dění.
- GRAFIKA_A_REKVIZITY.md — existující obrázky, retuše a potřebné nové assety.
- TESTY_A_OPTIMALIZACE.md — testovací scénáře a měřitelné požadavky.
- ANIMACE.md — původní detailní katalog chůze a gest, stále platný.
- scene_config.json — původní prostorový návrh (nové řízení v living_village_config.json má přednost).
- living_village_config.json — nový návrh stavu domácností, denního režimu a aktivit; není ověřený importní formát.
- assets/ — všech šest původních PNG, beze změny.
- original_v1/ — původní čtyři dokumenty a nastavení; historická reference, nikoli paralelní zadání. S původními assety obsahuje kompletní původní balíček.

## Omezení
Podklad 1448 × 1086 (4:3) obsahuje namalované postavy, kouř, světla oken a ploty. Retuš statických postav je nutná před simulací na dotčených místech. Nové rekvizity, varianty dveří a hotové animované modely nejsou součástí tohoto ZIPu; zadání popisuje jejich tvorbu. Všechny souřadnice a výchozí hodnoty musí Claude ověřit v editoru proti skutečným assetům a měřítku existující aplikace. 16:9 řešit rozšířením kompozice nebo schváleným ořezem, nikoli deformací. Styl je originální česká zimní lidová ilustrace; nejedná se o právní garanci podobnosti s konkrétními díly.
