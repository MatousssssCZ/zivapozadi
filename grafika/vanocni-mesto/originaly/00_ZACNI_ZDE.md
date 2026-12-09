# Vánoční město — předávací balíček pro Claude Code
Verze 1.0 • 9. 12. 2026 • projekt Živá pozadí

## Úkol
Implementuj do stávající aplikace klidnou živou vánoční scénu podle přiložených podkladů. Vytvoř opravdu hezkou detailní 3D historickou tramvaj a použij ji ve scéně. Výsledkem má být dlouhý souvislý záběr malovaného města s přirozeným každodenním životem, nikoli krátká opakovaná videosmyčka. Nejdříve přečti celý balíček a prozkoumej existující projekt, jeho renderer, export a znovupoužitelné postavy. Nezakládej novou aplikaci, pokud již projekt existuje.

## Pořadí čtení
1. 01_SCENAR.md — kde se co děje a jaké jsou vztahy mezi činnostmi.
2. 02_TRAMVAJ_3D.md — výtvarné a funkční zadání tramvaje.
3. 03_INTEGRACE_A_RENDER.md — vrstvy, perspektiva, export, výkon.
4. 04_ASSETY_A_KONTROLA.md — stav obrázků a přejímka.
5. config/scene_proposal.json — výchozí návrh parametrů, nikoli hotová mapa či implementace.

## Závazné volby uživatele
- Zachovat vzdálený vyvýšený pohled, ulici vlevo, velký strom uprostřed a barevné domy s dvouvěžovou katedrálou vpravo.
- Autoritativní pozadí je assets/background_master.png. Starší návrhy nepoužívat jako náhradu.
- Samostatně vrstvit pouze pouliční lampy a označený porost v pravém popředí. Levý strom, ostatní keře, lavička, plůtek a květináče jsou již součástí malby.
- Lidé mají přirozené činnosti a interakce. Jejich pohyb a oblečení musí vizuálně odpovídat malbě.
- Tramvaj musí být skutečně vymodelovaná ve 3D. Plochý obrázek tramvaje ani kvádr s texturou nejsou přijatelný finální model.

## Rozsah této dodávky
Balíček obsahuje zadání a obrazové podklady, nikoli hotovou aplikaci nebo hotový 3D model. Počty, časy a rozměry jsou návrhy pro implementaci. Existující kód nebyl v rámci přípravy balíčku kontrolován. Ilustrační náhled je náladová reference; hustota tramvají v něm není požadovaný provoz.

## Začni konkrétně
1. Zjisti stack, spusť současnou scénu a změř výchozí výkon exportu.
2. Zobraz master pozadí beze změny poměru stran. Přidej ladicí body tras a překážek.
3. Kalibruj kameru na koleje pomocí jednoduchého dočasného podvozku. Tento proxy model později nahraď plnohodnotnou tramvají.
4. Vymodeluj a samostatně prezentuj tramvaj ze čtyř úhlů; potom ji zapoj do scény.
5. Přidej lampy, porost a první chodce. Až budou měřítko a zakrývání správně, rozšiř aktivity.
6. Dodej spustitelný výsledek, krátký náhled a zprávu o měření. Nezůstaň pouze u plánu.

Neprováděj během implementace změny nesouvisející se scénou. Pokud některý asset vyžaduje opravu, oprav jej v pracovní kopii a původní referenci zachovej.
