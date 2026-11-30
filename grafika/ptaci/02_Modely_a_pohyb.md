# Model a animace

Osm původních SVG tvoří výchozí kresbu. Dvě varianty holuba (šedomodrá a rezavá), samec a samice vrabce i kosa, dospělá koňadra a rorýs ve spodním šikmém pohledu. Barvy, měkké siluety a množství detailů dolaď při skutečné velikosti postav v aplikaci. Pro kosa zachovej delší ocas, pro holuba objem hrudi, pro vrabce krátký kuželovitý zobák. Koňadře zachovej bílou tvář, černou hlavu a pruh na břiše. Rorýsovi dej dlouhá úzká křídla a jen mělce vykrojený ocas.

## Rozhraní dodaných kreseb

Každý model má plátno 160 × 120 a míří doprava. Souřadnice v atributu data-pivot jsou absolutní ve viewBoxu. Části identifikuj uvnitř jedné instance nebo při načtení doplň prefix. Transformaci aplikuj kolem úchytu pomocí translate(pivot), rotate, scale a translate(-pivot). Pro zrcadlení obrať celý kořen kolem středu těla, zachovej polohu aktivního místa došlapu.

| Vrstva | Použití |
|---|---|
| body, head | Těžiště a samostatné natočení hlavy. Zobák a oko jsou součástí hlavy. Pro zpěv odděl dolní čelist, pro krmení přidej lokální úchyt na špičku zobáku. |
| tail | Vyvažuje skok, rozvírá se při brzdění. Doplň druhý tvar rozevřeného ocasu. |
| wing_far, wing_near | Složené křídlo běžných druhů. U rorýse obě vrstvy již tvoří letovou siluetu. Vzdálenou vrstvu drž za trupem. |
| flight_far, flight_near | U čtyř pozemních druhů skryté náhradní letky. Při rozložení skryj složené křídlo, vzdálenou letku přesuň za tělo. Doplň tvary pro spodní polohu a poloviční složení. |
| leg_far, leg_near | Kořen nohy je bod u spodního obrysu těla, výchozí chodidla kolem y=88. Pro krok rozděl čáru na články a prsty. Rorýs v dodaném pohledu nohy pod tělem skrývá. |

Pro výpočet měřítka použij vzdálenost mezi špičkou zobáku a koncem ocasu v kresbě. Prázdné okraje SVG se do délky nezapočítávají. Při hloubkovém posunu přepočítej velikost i rychlost podle perspektivy scény. Na zemi se neotáčej okamžitým převrácením v plné šířce. Přesuň váhu na opěrnou nohu, na okamžik ukaž tříčtvrteční tělo a dokonči otočení. Pro odlet od kamery dopracuj zadní tříčtvrteční siluetu s překrytým zobákem a oběma kořeny křídel. Při náklonu rorýse ukaž zkrácení vzdáleného křídla. Ve velké vzdálenosti stačí tělo a dvě čitelné plochy křídel.

## Pohybové fráze

| Akce | Průběh a kontakt | Co kontrolovat zpomaleně |
|---|---|---|
| Chůze holuba | Střídavá opora, volná noha se přenese dopředu. Hlava krátce setrvá téměř na místě ve světových souřadnicích, tělo ji dožene, následuje rychlý posun hlavy vpřed. | Rytmus se váže na uraženou dráhu. Při zastavení zamrzne cyklus nohou a hlava se rozhlédne nezávisle. [Library of Congress – pohyb hlavy](https://www.loc.gov/everyday-mysteries/categories/zoology/item/why-do-pigeons-bob-their-heads-when-they-walk/) |
| Poskok vrabce | Přikrčení, odraz oběma nohama, krátký nízký oblouk, dopad a pružné snížení trupu. V sérii mírně měň délku, po posledním skoku delší rozhlédnutí. | Během letu obě chodidla opustí podklad. U krátkého přesunu se křídla zpravidla neotevřou. |
| Přesun kosa | Dva tři skoky nebo krátký běh, pozvolnější zabrzdění a nápadná pauza s hlavou nakloněnou k trávě. Pak teprve výpad zobáku. | Zobák skutečně dosáhne na cíl. Do běhu přepni střídavou práci nohou. |
| Koňadra na větvi | Těžiště posuň k nové opoře, sevři prsty kolem větve, přenes váhu a uvolni starý úchop. Při sběru zespodu otáčej tělo okolo úchytu. | Alespoň jedna opora je vázána k pohybující se větvi mimo krátký přeskok. Semeno v zobáku předej k chodidlu jen v kontaktu. |
| Vzlet | Vyber předem volný koridor, pokrč nohy, odraz a rozložení křídel se částečně překryjí. První silné záběry zvětšují vzdálenost od opory, pak nohy přitáhni. | Bod odlepení odpovídá poslednímu snímku kontaktu. Při leknutí zkrať přípravu, zachovej spojitost rychlosti. |
| Aktivní let | Záběr dolů provádí rozvinutá plocha, při návratu se křídlo částečně složí. Animuj rameno, zalomení i koncovou část. Holub působí těžším pravidelným letem, drobní pěvci střídají krátké série záběrů s přitažením křídel. | Silueta se mění i v šířce. Na křivce určuje náklon změna směru. Začátky záběrů různých ptáků mají vlastní fázi. |
| Přistání | Sniž rychlost po oblouku, přizvedni trup, rozšiř ocas, vysuň nohy, zachyť přesný cíl a až potom slož křídla. Při obsazené větvi obleť cíl. | Chodidla dosednou v úrovni povrchu, pták se poslední snímek neposune skokem. |
| Klid a péče | Dlouhé nehybné úseky přeruš pohledem stranou, protažením jednoho křídla nebo otočením hlavy k peří. V chladu lze mírně zvětšit obrys opeření. | Klidná postava v malé velikosti nesmí opticky vibrovat. |

Pro první ladění vrabčího skoku zkus dobu letu 0,10–0,16 s. Chceš-li jednoduchou balistiku, pro stejnou výšku odrazu a dopadu platí h = gT²/8. Při T = 0,14 s vyjde asi 2,4 cm ve světovém měřítku. Vodorovnou dráhu nastav podle vzdálenosti cíle, vysokou překážku řeš přeletem. Jde o ladicí příklad, nikoli naměřený parametr druhu. Při 24–30 snímcích za sekundu používej spojitou fázi animace a dle potřeby zjednodušenou stopu rychlé letky. Zkontroluj, že export nezobrazuje při každém snímku stejné postavení křídel.
