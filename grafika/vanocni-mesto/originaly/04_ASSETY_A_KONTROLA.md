# Obrázky, známé limity a přejímka

## Obsah assets
- background_master.png: poslední schválené čisté pozadí, bez lidí, tramvají, pouličních lamp a pravého porostu. Levá zeleň, lavička, plůtek a květináče zůstávají součástí malby. Toto je pracovní základ.
- reference_populated.png: původní náladový náhled s tramvajemi a lidmi. Není přesně zarovnaný s masterem po generativních úpravách; nepoužívat prosté odečtení obrázků k maskování.
- reference_selection.webp: uživatelovo vyznačení pravého porostu. Pouze referenční anotace, nikdy součást výsledné scény.
- foreground_right_DRAFT.png: samostatný porost s alfa kanálem. Vyžaduje vizuální kontrolu hran, barevných lemů a měřítka; není přesně původní geometrie porostu. Nejde o garantovaný produkční výřez.
- lamp_DRAFT.png: jedna lampa pro opakované rozmístění, má alfa kanál, ale viditelný široký poloprůhledný závoj. Není připravená k přímému kompozitingu bez opravy. Oddělit tělo lampy od světelného efektu; žádné tmavé obdélníky. Světelný halo případně generovat samostatně. Originál neměnit.
- manifest.json: skutečné rozměry, režim a kontrolní součty souborů.

Průhlednost byla zkontrolována technicky: pravý porost RGBA s alfa 0–255; lampa RGBA s alfa 0–254. Samotná existence alfa kanálu nepotvrzuje čisté ořezání. Lampa nesmí po opravě zesvětlovat/ztmavovat velkou plochu domu kolem sebe. Oba drafty otestovat na bílém, tmavém, barevném a reálném pozadí. Opravit kontaminaci hran, případně vymodelovat lampu jako jednodušší 3D objekt podle reference. Nepoužívat mechanické odstranění všech tmavých pixelů, zničilo by kov i větve.

## Chybějící assety, které vytvoří Claude
3D tramvaj a její interiér/posádka; postavy a jejich oblečení z existujícího systému; lokální dveře a interiéry pro návštěvu obchodu; lopata, tašky, kelímek, rukavice a fotoaparát; sněhulák ve stavech; sněhové masky; případná subtilní trolej; zvukové efekty z oprávněných zdrojů nebo syntéza. Hudba ani zvuky nejsou součástí balíčku. Starý šestidílný arch rekvizit je záměrně vynechán.

## Kontrolní seznam před dokončením
### Vizuál
- Poměr obrazu není natažený, kamera se nepohybuje.
- Architekturou zůstává poslední barevné město s dvojvěžovou katedrálou.
- Lampy ani pravý porost nemají obdélník či mlhu kolem sebe; levý strom a lavička nejsou zdvojené.
- Malované postavy a 3D tramvaj patří do stejné barevné a světelné atmosféry.
- Tramvaj má čitelné rámy, podvozek a interiér, není krabice s texturou.
### Pohyb a interakce
- Kola sedí na kolejích ve vzdálené, střední i blízké poloze a při zatáčení.
- Zastavení je plynulé, dveře neprotínají lidi, nástup a výstup proběhnou v pořadí.
- Chodci nepřecházejí přes přijíždějící tramvaj, neprocházejí ploty a květináči.
- Správné zakrývání člověk/lampa, člověk/pravý porost a člověk/tramvaj.
- Lidé nezmizí ve výhledu, nevstupují zavřenými dveřmi, nekloužou po zemi.
- Sněhulák a uklizený sníh nezmizí po odchodu účastníků.
### Provoz
- Dva exporty se stejným seedem mají stejný průběh událostí.
- Při seeku/exportu není animace závislá na reálném čekání.
- Během 15 min paměť neroste bez omezení; dlouhý export neskladuje všechny snímky v RAM.
- Report uvádí skutečně změřený výkon, ne domnělé procento zrychlení.

## Odevzdání od Claude
Spustitelná scéna ve stávající aplikaci; zdrojový a přenosný model; opravené pracovní assety odděleně od originálů; krátký náhled; seznam ovládání; popis spuštění a exportu; stručný přehled známých limitů a naměřeného výkonu. Nesplněné body uvést otevřeně, neoznačovat je automaticky jako hotové.
