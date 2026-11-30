# Složení kolemjdoucích

Ovládání: horní lišta **Složení ▾** (vedle hustoty davu) a panel **Činnosti → Procházky**. Každý typ má posuvník relativní četnosti 0–100 (0 = vypnuto) a vedle něj vypočtený podíl nově příchozích. Tlačítko **Obnovit výchozí složení**. Ukládá se do `crowd.mix` scény; starší scény bez vah mají výchozí složení a svou hustotu.

| Typ | Výchozí váha | Úchop a pohyb |
|---|---:|---|
| Bez rekvizity | 40 | volné ruce (kyv proti kroku), varianta: ruce v kapsách |
| S nákupem | 20 | látková taška / papírová taška / dvě tašky; ucho pod dlaní, menší rozmach paže, plnější nákup = menší, tlumený výkyv tašky |
| S kávou | 10 | kelímek před tělem, loket ohnutý; občas zpomalí a upije (ruka k ústům, kelímek se nakloní) |
| S batohem nebo taškou přes rameno | 12 | batoh na zádech (zepředu vykukuje, popruhy přes ramena) / brašna u boku s popruhem přes trup; občas si upraví popruh |
| S pečivem | 5 | papírový sáček v ohbí lokte, varianta s bagetou |
| S dárkem | 5 | malý pod paží / velká krabice oběma rukama u trupu |
| S balíkem | 3 | karton opřený o trup, ruce u spodní hrany |
| S květinou nebo větvičkami | 2 | květináč u hrudi / svazek větviček pod paží |
| S bruslemi | 1 | brusle na tkaničkách, výkyv se zpožděním |
| Se sáňkami | 1 | sáňky na provázku za chodcem (napnutý při tahu, povolený, když stojí); jen ve scéně s oblastí sněhu – jinak se nelosují a u posuvníku je důvod |
| Se stromkem | 1 | stromek v síťce vodorovně pod paží (kmínek vpřed); větší osobní prostor při míjení |

## Jak se losuje (`src/core/sim/carry.ts`)
- Kdy chodec přijde, rozhoduje dál hustota davu. Při příchodu (`enterScene`) dostane právě jeden typ úměrně vahám způsobilých typů. Losuje se z vlastního proudu (seed scény, id postavy, pořadí příchodu), takže změna poměru neposune RNG postav.
- Dítě, člověk se psem na vodítku a dvojice za ruce dostanou jen typy bez úchopu v ruce (bez rekvizity / batoh).
- Všechny váhy 0 → chodci bez rekvizity (v nastavení upozornění). Hustota 0 → nikdo nepřichází (beze změny).
- Změna vah platí pro další příchozí; kdo je v záběru, nese svou věc až za okraj. Překreslení ani změna okna typ nelosuje znovu.
- S plnýma rukama (vše kromě „bez rekvizity“ a batohu) chodec nevolí nákup u stánku, kávu ani hry s dítětem.

## Kreslení (`src/core/render/carryProps.ts`)
Vektorově v souřadnicích postavy, polohy z kostry (dlaně, lokty, trup, směr vpřed). Věc u vzdálené ruky a batoh zepředu se kreslí za tělem, ostatní navrch; dlaň bližší ruky zůstává nad uchem tašky. Funguje pro malované i vektorové postavy a oba směry chůze.

## Ověření
- 20 000 losování: váhy 60/30/10 → 59,9 / 29,9 / 10,3 %; po zvýšení kávy na 30 → 50,1 / 24,7 / 25,2 %; výchozí složení odpovídá vypočteným podílům; všechny nuly → 100 % bez rekvizity; scéna bez sněhu → žádné sáňky.
- „Jen nákup“: každý běžný dospělý příchozí nese nákup (děti a lidé se psem bez rekvizity). Totéž „jen káva“.
- Přepnutí nákup → káva za běhu: lidé s taškou v záběru si ji ponechali až do odchodu, noví přicházejí s kávou.
- Příchody za 10 min (ulice): výchozí 73, víc kávy 71 – drobný rozdíl, protože lidé s plnýma rukama nejdou nakupovat (jinak dlouho zůstanou ve scéně).
- Kontrolní snímky každého typu v obou směrech (malované i vektorové postavy).

Volitelné reakce ze zadání (vítr a čepice, výlohy, rozhovor, pozdrav, vyhnutí se pluhu…) zatím nejsou svázané s rekvizitou; pozdravy, rozhovory a zastavení u výlohy aplikace už měla.
