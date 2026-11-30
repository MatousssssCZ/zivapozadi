# Simulace a nastavení scény

## Jak přeložit kreslenou scénu do prostoru ptáka

V editoru využij existující vrstvy a přidej značky pro místa, která obrázek sám nepopisuje. Bod pro posed nese polohu, hloubku, orientaci, kapacitu a odkaz na rodičovský objekt. Plocha země nese polygon a druh podkladu. Koridor ve vzduchu vymezuje prostor bez neprůchozí části fasády. Objekty vegetace mohou nabídnout oddělenou přední a zadní masku. Pták uvnitř živého plotu má být částečně zakrytý. Opěrný bod na větvi sleduje pohyb větve ve větru.

Zvlášť označ typ příležitosti (semeno, bobule, hmyz, listí k obracení, mělká voda, budka, otvor pod střechou), dostupnost a případnou zásobu. Kapacitu jednoho konkrétního posedu rezervuj před přistáním. Na hlubokém sněhu sniž přístup k potravě podle skutečného odkrytí podkladu. U starší scény bez značek editor nabídne doplnění. Naplánuj pouze průlety s potvrzeným volným prostorem. Nelze-li prostor určit, ponech scénu bez ptáků do doplnění značek.

## Jednotlivec a hejno

Rozhoduj v událostech nebo v pomalejším taktu (výchozí 4 Hz); samotný pohyb vykresluj při každém snímku. Každý jedinec má druh, variantu, aktuální akci, cíl, energii/hlad pro potřeby animace, míru ostražitosti, čas posledního vyrušení, ID skupiny a vlastní fázi animace. Při stejné konfiguraci a seedu musí jít přehrát tentýž záběr.

1. Zkontroluj přípustnost druhu pro datum, místo a denní dobu. Měsíční výskyt rorýse má přednost před obecnou vahou období v JSON. Pro přechod lze lineárně zvedat váhu 22. dubna až 7. května a snižovat ji 25. července až 25. srpna. Jde o plynulý výtvarný preset.
2. Z kandidátních akcí vyřaď ty, pro které chybí potrava, partner, volné místo nebo cesta. Zbývající váhy uprav podle sezóny, potřeby, vyrušení a času od poslední stejné akce. Vybírej při dokončení fráze. Přerušuj ji jen při hrozbě, ztrátě cíle či editaci scény.
3. Přechody pro zemního ptáka: klid → pohled → přesun → sběr → polknutí nebo přenos → klid. Z kterékoliv zemní akce vede při hrozbě cesta přes ostražitost k ústupu či vzletu. Po letu následuje přiblížení → kontakt → ustálení. Rorýs má vlastní větev průlet → zatáčka → klouzání → záběry → odlet či vlet do označeného otvoru.
4. Hrozbu vyhodnoť z odhadu nejbližšího míjení ve světových souřadnicích, rychlosti přibližování, viditelnosti a krytu. Pták zaznamená hlavně aktéra mířícího k němu. První vrabec v ohrožení odskočí nebo vzlétne, sousedé v dohledu reagují s vlastní prodlevou (pro začátek 0,08–0,45 s). Vzdálená skupina pokračuje v původní akci. Návrat umožni po zklidnění s delší prodlevou než odlet, aby u psa trvale stojícího u krmítka nevznikla smyčka.
5. Skupina sdílí oblast zájmu. Členové mají vlastní cíle, rychlosti a rozestupy. Část stále sbírá potravu, zatímco jiný pták hlídkuje nebo už odletěl. Na obloze používej u rorýsů volně související průlety s odlišnými poloměry zatáček. Vyhnutí překážce řeš před příletem. Když cíl zmizí, uvolni rezervaci a vyber jiný dosažitelný posed nebo odlet za okraj.

## Ovládání

- **Ptáci** zapne vrstvu. **Celková hustota** mění cílovou obsazenost. Pět samostatných posuvníků mění relativní zastoupení každého druhu mezi způsobilými; nula ho vyřadí. Všechny nuly znamenají žádné ptáky. Zvýšení rorýsů v lednu nevynutí jejich přílet.
- **Velikost skupin** a **četnost průletů** ovládají odlišné jevy. Větší skupiny při stejném počtu jedinců mají znamenat méně skupin. Mezní počet počítej v jedincích i při příchodu celého hejna. Poslední možná místa lze nechat volná.
- Datum/období, počasí, čas a seed převezmi z projektu. Po změně hustoty uprav přirozené příchody a odchody. Při tvrdém přepnutí kalendáře v editoru obnov náhled deterministicky. Volitelná zvuková stopa používá společnou hlasitost prostředí a vzdálenost od kamery; bez vhodných zvukových podkladů ponech viditelný pohyb zobáku v tichu.
- Starší uložené scény načti beze změny kompozice, vrstvu v nich ve výchozím nastavení vypni. Uživatel může upravit a uložit vlastní profil. Po otevření zachovej nulové hodnoty i ručně zakázané druhy.
- U sdílených geometrií cacheuj cesty a palety, v dálce vynech nohy a kresbu peří, seskup hledání sousedů prostorově. Při opuštění scény odstraň rezervace i registrace k událostem. Po pauze nedoháněj zmeškané průlety v jediném snímku.

## Přejímka

| Scéna nebo test | Očekávaný výsledek |
|---|---|
| Zasněžená vánoční ulice, prosinec, soumrak | Holubi na kryté římse, vrabci mají šanci jen u vhodného krytu, koňadra využije případné krmítko. Žádný rorýs. Po odhrnutí může holub prozkoumat nově odkrytá semena. |
| Park v květnu za svítání | Samec kosa může zpívat z vyvýšeného bodu, koňadra prozkoumá větev či budku, na trávníku je čitelný samostatný sběr potravy. Po vypnutí zvuku lze rozpoznat zpěvní postoj. |
| Červencové náměstí navečer | Rorýsi prolétají v obloucích nad střechami, u fasády mizí jen v označeném otvoru. Holubi na zemi drží jinou hloubku a tempo. |
| Říjnový park po dešti | Kos obrací list nebo odebírá bobuli, vrabci poskakují do krytu. Zamrznutí konkrétní louže vyřadí pití právě u ní. |
| Dítě, pes, kočka a tramvaj | Nasimuluj míjení a přímé přiblížení. Porovnej ptáky blízko, daleko i za překážkou. Po odchodu aktéra se různí jedinci vracejí v odlišnou dobu. |
| Obsazená větev, odebrané krmítko, nulová hustota | Dva ptáci nesedí na jednom bodě. Rozpracovaný přílet může bezpečně pokračovat jinam. Po odeznění odletů zůstane scéna prázdná. |
| 10 minut se stejným seedem, náhled a export | Porovnej stav ptáků ve stejném simulačním čase při 30 a 60 fps. Sleduj opakování záběrů, klouzání nohou, skoky při otočení a přelety skrz střechu. |
| Stresový test | Změř náklady stejné scény s 0, 12 a 30 jedinci ve stejném rozlišení. Zapiš medián a 95. percentil času snímku na cílovém zařízení. Ověř také načtení staré scény a uložení všech pěti posuvníků. |

Pro kontrolu vzácných akcí v ladicím režimu vynuť konkrétní legální přechod u vybraného druhu a zobraz cíl, úchyt a důvod přerušení. V běžném přehrávání mohou celé minuty projít bez mimořádné události.
