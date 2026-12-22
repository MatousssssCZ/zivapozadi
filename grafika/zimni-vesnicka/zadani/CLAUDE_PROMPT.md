# Claude Code – implementace simulace živé zimní vesničky (v2)

Jsi vývojář existující aplikace Živá pozadí. Dostáváš všechny podklady původní scény a nový návrh pro skutečně živou vesnici. Implementuj do existujícího projektu, nikoli jako samostatnou aplikaci. Cílem je relaxační obraz, který lze sledovat 60–180 minut: při každém pohledu se odehrává něco jiného, činnosti mají viditelný smysl a přitom scéna zůstává klidná.

## Autorita podkladů
Tento dokument a nové soubory SIMULACE_VESNICE, KATALOG_CINNOSTI, SCENAR_A_PERSPEKTIVA, GRAFIKA_A_REKVIZITY, TESTY_A_OPTIMALIZACE a living_village_config.json rozšiřují původní zadání. Pokud je rozpor, nová simulace trvalých domácností má přednost před původním náhodným spawnem chodců. Původní animace, modely, render, vizuální styl, měřítko a požadavky na přirozenost nadále platí. Pro kompletní původní specifikaci čti original_v1/CLAUDE_PROMPT.md a ANIMACE.md; scene_config.json ber jako návrh geometrie, ne ověřený importní formát. Nekopíruj JSON bez adaptace.

## Hlavní požadavky
- Audituj stávající repository, AGENTS.md, scény, editor, modely, IK, pohyb, aktivity, psy/kočky/ptáky/koně, sníh, export a profilování. Sepiš mapu reuse/adapt/new a skutečné chybějící assety. Nevymýšlej dostupnost modulů.
- Vytvoř novou scénu s dodanými šesti PNG, stávajícími vektorovými postavami a novými venkovskými vzhledovými presety. Případně vytvoř chybějící jednoduché vektorové rekvizity. Náročné malované assety označ k dodání. Nevkládej do produkce viditelně nehotovou činnost bez potřebné grafiky.
- Všechna nastavení a logika se vztahují pouze na tuto scénu nebo jsou volitelně znovupoužitelné; nepoškoď ostatní scény.
- Postavy patří k domácnostem, mají trvalé ID, oblečení, roli, domov a potřeby. Obyvatel zmizí jen za skutečným zákrytem, dveřmi či mimo obraz. Hosté jako pošťák vstupují zvenčí a zase odcházejí. Při návratu z domu se nezmění vzhled.
- Činnosti řiď vícefázovými stavovými automaty a lehkým plánovačem (utility scoring + rezervace lokací, zdrojů a účastníků). Bez runtime LLM. Volba činnosti musí mít důvod (potřeba, denní režim, počasí, situace).
- Při práci zachovej přesný kontakt ruky a nástroje, nohy a země, přenos těžiště a fyzicky uvěřitelný pohyb. Znovu použij stávající systémy, zejména chůzi, odhrnování, stavbu sněhuláka, sáňky, zvířata a další, pokud existují. Dodrž původní návrh osmi vzhledových presetů, více směrů, různých proporcí a IK.
- Dřevo, sníh, zrní, náklad, stopy, sněhuláci a stav dveří přetrvávají a ovlivňují další rozhodnutí. Změny mají být místní, estetické a omezené; nesmí samovolně resetovat během viditelné činnosti.
- Denní doba ovlivňuje režim; volitelný trvalý vizuální soumrak nebo den nezastavuje hodiny simulace. Nabídni oddělené nastavení vizuálního času a režimu aktivit (např. odpoledne uzamčené).
- Cíl: 28 návrhových rezidentů (jen 6–10 venku typicky, max. 14 lidí včetně hostů), 2–4 viditelné souběžné účelné činnosti, zbytek běžná chůze/klid. Vzácné události jemné, nikoli groteskní. Nenechávej scénu stále přeplněnou.
- Původní podklad má statické postavy i kouř; retuš/čisté vrstvy jsou předpokladem příslušných dynamických efektů. Neanimuj přes namalované postavy; pokud retuš není dostupná, dočasně vynech dotčenou oblast a nahlas blokátor.
- Používej deterministické hodiny a seed, stabilní simulaci při různém exportním FPS, separátní rozhodování a render. Optimalizaci ověř měřením, ne odhadem.

## Pořadí práce
1. Audit, import scény, vizuální kontrola zón, hloubkové masky, testovací trasa a dvě přirozeně animované postavy.
2. P0 živý výřez: domácnosti/identita, příchody od domů, odhrnování, nošení dříví, dětská hra, pozdrav sousedů, pes a ptáci (pokud dostupní); implementuj trvalé důsledky. Proveď nejprve krátký funkční export.
3. P1 rozšíření běžného života: štípání, studna, obchod, pošťák, hospodářství, sáňkování, sněhuláci, návštěvy, kostel, koňské saně, průběžný stav prostředí. Vše zapoj do editoru a scheduleru; aktivuj jen ověřené činnosti.
4. P2 jemná režie: vzácné interakce, koledy, lampář, živé osvětlení, variabilita počasí, další zvířata a činnosti. Neřeš složité animace na úkor kvality již hotových.
5. Testy 60 a 120 minut, regresní testy, profilování a ladění. Export finálního ukázkového klipu v reálném měřítku.
Každá etapa musí být funkční a bezpečně vypnutelná. Nezastavuj se po návrhu architektury; realizuj dostupné kroky a reportuj konkrétní blokátory.

## Výstup práce
Seznam skutečně upravených souborů, mapa znovupoužitých a nových funkcí, dokumentace konfigurace, návod na použití editoru, funkční náhled/export, metriky výkonu před/po, splněné testy, známé nedostatky a seznam nedodaných grafických assetů. Neoznačuj aktivitu za hotovou, dokud odpovídá akceptačnímu scénáři. Nevytvářej umělé demo, které obchází reálnou simulaci.
