# Živá pozadí · Ptáci českého města
## Zadání pro Claude Code

Přidej do stávající aplikace pět druhů ptáků podle tohoto balíčku. Výsledek má fungovat v běžném přehrávání, editoru i exportu celé scény. Ve scéně musí jít chvíli sledovat jednotlivého ptáka a rozpoznat, co upoutalo jeho pozornost, kam míří a proč odletěl. Počítej i s klidnými úseky bez viditelné aktivity.

1. Projdi načítání scén, animace postav a zvířat, společné hodiny, počasí, souřadnice země, hloubkové vrstvy a export. Využij jejich skutečná rozhraní. Názvy v balíčku popisují data a chování, nikoli předepsanou strukturu repozitáře.
2. Přečti **01_Chovani.md**. Přenes druhové rozdíly do výběru cílů, potravy, povolených akcí, denního rytmu a skupin. **druhy.json** obsahuje pět profilů s výchozími hodnotami. Referenční délka je zaokrouhlené měřítko ilustrace, všechna čísla pro četnost, počet a časování jsou návrhové parametry.
3. Použij vrstvy souborů v **models/** jako editovatelné základy. **02_Modely_a_pohyb.md** určuje úchyty, práci s jednotlivými postoji i to, které pohledy a tvary musíš dopracovat. Přehled všech dodaných variant otevřeš v **Nahled.html** po rozbalení ZIPu.
4. Implementuj editor, simulaci, reakce na dění a kontrolní scénáře podle **03_Integrace_a_overeni.md**. Začni s jedním chodícím holubem a jednou sýkorou na větvi. Po ověření kontaktu a přistání dokonči všech pět druhů, čtyři období i editor.
5. Spusť aplikaci, ověř běžné přehrávání i export a odevzdej seznam změn, výsledky kontrol a ukázky čtyř scén. Zaznamenej skutečné omezení tam, kde projekt nedodává potřebný vstup. Například bez mapy sněhu použij ručně označené odkryté plochy. Připravené animace zobraz ve stávajícím výtvarném stylu.

**Věta pro předání:** „Rozbal tento balíček, začni souborem 00_Zacni_zde.md a implementuj do naší aplikace popsané modely i jejich celoroční chování. Výsledek ověř ve scéně i při exportu.“

## Krmítka
Implementuj i 04_Krmitka.md. Tři vektorové objekty a souřadnice jejich úchytů najdeš v krmitka/. Všechny tři jsou součástí náhledu.
