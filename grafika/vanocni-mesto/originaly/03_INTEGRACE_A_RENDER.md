# Integrace, perspektiva, vrstvy a výkon

## První průzkum
Claude musí nejprve projít existující AGENTS.md a projekt. Zjistit renderer, framework, způsob animace lidí, rozlišení exportu, kodek, časování, současné úzké hrdlo a existující moduly. Balíček nepředepisuje migraci enginu. Znovu použít funkční systém davu, psů, sněhu a odhrnování, pokud existuje.

## Assety a vyrovnání
Master má 1672 × 941; není to přesný poměr 16:9. Nedeformuj ho při exportu. Pro 1920 × 1080 nebo 3840 × 2160 zvol zdokumentované nepatrné oříznutí nebo doplnění okrajů. Všechny normalizované body převáděj stejnou transformací. Upscaling nezaručuje nový detail; 4K výstup uváděj jako export, nikoliv nativní 4K podklad.

Foreground vegetation je nová interpretace původního porostu, ne pixelově přesný výřez. Má jiné proporce a horní okraj; srovnat ji podle kmene, paty a prostoru u pravého domu. Maska může krýt část fasády, ale ne náhodně celý obchod. Ukotvení určuje skutečná poloha na zemi, nikoliv levý horní roh PNG.

## Prostor
Kalibruj nejprve 3D rovinu země a perspektivní kameru. Namalované koleje obkresli jako samostatné dráhy s ladicími kontrolními body; odhad vanishing point není finální kalibrace. Změř v obraze více šířek kolejí v různých vzdálenostech a porovnej projekci modelu. Namalované tratě mohou mít nepřesnosti — neřeš je skokovým přepínáním měřítka vozu.

V configu nejsou finální dráhy záměrně: jejich vymyšlené souřadnice by zavedly tramvaj mimo koleje. Doplň je nad skutečným masterem a exportuj samostatně po kalibraci. Každá dráha musí mít definovaný směr, cestu mimo obraz a místa bezpečného zastavení.

Chodce projektuj ze společné roviny nebo z kalibrované mapy perspektivy. Výška člověka se mění s hloubkou, nikoliv s aktuální animací. Chodidla musí držet zem, při chůzi nedovolit klouzání. Stíny měkké, jednotně orientované a přiměřeně slabé.

## Zakrývání
1. Statický master.
2. Lokální masky změn: sníh, dveře, okno, sněhulák.
3. Vrstvy objektů podle hloubky: tramvaj, chodci, pes, lampy a pravý porost.
4. Jemné světelné efekty a sníh podle hloubky.

Tento seznam je koncept, nikoliv pevné pořadí všech objektů. Lampy se řadí podle paty na zemi; člověk za lampou musí být zakryt její neprůhlednou částí. Pohyb před lampou má opačné pořadí. Pro 3D tramvaj a 2D chodce je potřeba společná hloubka nebo rozdělené renderovací průchody/masky, ne celý WebGL canvas trvale nad vším.

Pravý strom včetně keřů může být pro pilot jedna přední occlusion vrstva. Chodci mají trasu za ní; pokud mají chodit i mezi stromem a předními keři, musí se tento asset rozdělit a mít více hloubkových kotev. Nedělej automaticky všechny průhledné části stromu kolizními.

Levý strom, lavička, plůtek, květináče a spodní keře jsou v pozadí. Bez dalších masek NEUMÍ zakrýt nového chodce. Ve výchozím pilotu kolem nich veď trasy tak, aby zakrývání nebylo potřeba. U lavičky raději zakaž sezení než vizuální chybu. Uživatel požádal oddělit pouze lampy a pravou zeleň; nevyráběj automaticky další celoplošné vrstvy.

## Perzistence a scheduler
Každá aktivita má podmínky, rezervované místo, účastníky, stavy a ukončení. Když není místo, odložit; ne teleportovat. Při zrušení uvolnit rezervace, bezpečně odložit náčiní a odvést postavy. Sněhulák a úklid mají stav nezávislý na postavách. Změna seedu nebo reset je explicitní akce. Start exportu nesmí resetovat svět každou minutu.

## Výkon a export
Výchozí pilot 1080p / 30 fps. 4K až po ověření. Statické pozadí načíst jednou, neměnit velikost a nedekódovat každý snímek. Textury a materiály sdílet, světla a stíny omezit dle měření. Simulace má pevný krok, export žádá přesný čas snímku n/fps, nezávislý na rychlosti počítače.

Změř odděleně: update simulace, render 2D, render 3D, převod/čtení snímku, kódování a zápis. Uveď rozlišení, fps, hardware, délku klipu a čas exportu. Neslibuj zrychlení bez srovnání stejného úseku před/po. Pokud je bottleneck čtení GPU nebo encoder, snižování počtu chodců nemusí pomoci. Debug UI do exportu nepatří.

Nejdřív krátký 30s technický klip, poté 3min klip s tramvají, pak 15min kontrola scheduleru; hodinový export až po opravě zjevných vad. Neukládat všechny nekomprimované snímky do paměti. Dlouhý běh musí mít bounded cache a průběžný zápis.

## Fáze dodávky
P0: master, lokální debug mapa, kalibrace tratě a výkonový baseline.
P1: dokončený model tramvaje, průjezd oběma směry, správná kola a kamera.
P2: lampy/porost, základní dav, přechod, zastavení a nastupování.
P3: obchody, pes, rozhovory, sněhulák, úklid a perzistence.
P4: vzácné příběhy, jemné zvuky/sníh, ověřený export.

Nastavení pro uživatele: hustota davu a typů, četnost tramvají, intenzita sněhu, hlasitost ruchu, povolené aktivity, seed. Diagnostické technické volby držet v odděleném vývojářském panelu.
