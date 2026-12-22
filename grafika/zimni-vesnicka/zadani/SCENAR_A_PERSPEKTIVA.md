# Režie konkrétní vesničky

## Podklad a prostor
Dodaný obrázek 1448 × 1086: velká levá chalupa, menší chalupa za ní, dvě chalupy vpravo, cesta s esovitou zatáčkou stoupající k horizontu a kostel nahoře vpravo. Široká volná sněhová plocha v popředí. Na původním obraze již jsou lidé, kouř a některé statické ploty. Plán je podle vizuálního náhledu, souřadnice normalizované a pouze kandidátní; masky/footprinty a průjezd ověřit v editoru, nikoli automaticky převzít.

| Zóna | Orientační rozsah x,y | Dění / navazující vizuální podklady |
|---|---|---|
| Z01 velká chalupa vlevo | x 0–0,35; y 0,48–0,61 | úklid u skutečně přístupného plotu, vchod není z čelní strany viditelný; vstup za levou hranou/za domem |
| Z02 levý dvorek mezi chalupami | x 0,30–0,49; y 0,49–0,60 | krátké návštěvy, dřevník na dostupné ploše mimo existující ploty; ověřit průchod |
| Z03 pravé domy | x 0,69–1,00; y 0,49–0,58 | nákup, návštěvy, úklid u dveří vpravo kolem x .95, y .50; nutno doplnit/sjednotit samostatné dveře |
| Z04 cesta | x 0,52–1,00; y 0,40–0,90 | účelné cesty, pošťák, koňské saně, míjení; hlavní dopravní koridor |
| Z05 levá volná plocha | x 0,16–0,45; y 0,65–0,80 | sněhulák, koulovačka a andělíčci; nesmí zasáhnout cestu |
| Z06 klidný středolevý okraj | x 0,10–0,35; y 0,60–0,66 | krmítko, případně lavička, krmení/pohledy; zamezit kolizi se Z05 |
| Z07 vzdálený kostel | x 0,62–0,81; y 0,21–0,28 | návštěva/zvonění pouze pokud vznikne spojitá stezka; jinak lidé odcházejí za zákrytem v zatáčce |
| Z08 okraj popředí | x 0,00–0,25; y 0,85–1,00 | statické objekty pro hloubku, občas zvíře; divácké okno, ne permanentní dav |
| Z09 hospodářství/obchod | mimo rám nebo potvrzený vhodný dvůr | doplnění zásob, příchody návštěvníků; aktivovat viditelné úkony až po dodání příslušných rekvizit |
| Z10 sáňkovací svah | zatím bez ověřené dráhy | vyžaduje samostatný návrh svahu, stoupací stezku a bezpečný dojezd; do té doby A13 na cestě |

### Trasy
Původní scene_config.json zachovává návrh trasy, ale hlavní stopa skutečně sleduje esovitou cestu: kandidátní body zespodu (1.04,.80), (.88,.78), (.84,.73), (.90,.67), (.83,.60), (.69,.56), (.57,.52), (.62,.48), (.66,.44), (.60,.41), (.50,.39). Toto jsou kontrolní body k ručnímu doladění, nikoli schválené navigační uzly; zejména dolní konec a napojení nutno ověřit. Pro vzdálené zakončení použij zákryt za chalupou/terénem nebo přidat fyzicky uvěřitelnou odbočku; ne despawn uprostřed pohledu. Pro koně ověř šířku, radius zatáčky a vzdálenost saní od koně. Chodce směruj mimo průjezd při práci; přidat krátké vedlejší trasy k validním vchodům a zónám. Příchozí z levého okraje prochází pouze skutečným volným koridorem, ne skrz dům. Posuny měřítka plynulé, podle lokální hloubky, ne jen y. Obyvatelé a objekty s foot anchorem. Realizuj správnou okluzi statických plotů a okrajů domů pomocí oddělených masek; alfa stromů/plotu zachová otvor mezi větvemi/plaňkami.

## Ukázkové dění 12 minut (příklad, nikoli pevně loopovaný scénář)
| Čas videa | Popředí / střed | Vzadu / doprovodné dění |
|---|---|---|
| 0–2 min | U levé chalupy odhrnuje obyvatel sníh; druhý nese polena; děti přicházejí s rodičem do herní zóny | Ptáci objevují zrní, po cestě jde soused |
| 2–4 min | Děti začnou kutálet sněhové koule, rodič jim pomáhá; odhrnovač odchází s lopatou | Pošťák přichází z okraje, obchází chalupy; pes očichává sníh |
| 4–6 min | Sněhulák dostává mrkev; obyvatelé se zdraví na kraji cesty; jedna osoba jde s košíkem | Kůň se saněmi přijede, krátce zastaví, pokud cesta validní, ostatní mu uhnou |
| 6–8 min | Pár se prochází, krátce se zastaví u hotového sněhuláka; dítě se veze na saních | U zásobování ubývá náklad, zvířata mění polohu |
| 8–10 min | Klidnější chvíle, senior zamíří domů, dvě děti si chvíli hrají, kočka se usadí u domu | V dálce procházejí dvě malé postavy, z komínů stoupá kouř |
| 10–12 min | Někdo doplní krmítko, další projde s dřívím, rodič odvádí dítě domů | Pošta odchází, ptáci přilétají, stopy a sněhulák zůstávají |

Pokud se objekt nebo místo zatím nemůže použít, scheduler jej přeskočí, nevykresluje chybějící rekvizity. Náhodné drobné epizody max 1 současně. Pohled na dokončené činnosti je stejně důležitý jako samotná práce. Žádné titulky, jména, HUD či gamifikace ve finálním videu.
