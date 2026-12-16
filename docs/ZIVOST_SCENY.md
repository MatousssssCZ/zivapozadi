# Živost scény – „pořád se něco děje“

Každá činnost (pád, prvek na bruslích, úklid sněhu, traktor, odjezd auta, sněhulák, koulovačka…)
má vlastní plánovač s pauzami v řádu minut. Proto se dřív sešly dlouhé chvíle, kdy se ve scéně nic
výrazného nedělo. Nově nad nimi běží **hlídač živosti** (`src/core/sim/liveliness.ts`).

## Jak funguje

Každou půlsekundu hlídač zjistí, které výrazné události právě běží (`notableNow`). Když

- **neběží nic výrazného déle než `idle` s** (výchozí 6 s), nebo
- **nic nového nezačalo déle než `fresh` s** (výchozí 30 s),

spustí další událost, kterou scéna umí. Události se střídají (nejdéle nepoužitá má přednost) a každá
má vlastní minimální odstup – pád nejdřív po 90 s, rukavice po 150 s, trik na bruslích po 25 s,
úklid po 90 s, traktor po 120 s atd. Když událost zrovna nejde (nikdo vhodný, zóna obsazená), zkusí se
znovu za 15 s. Rozhodování je deterministické (seed scény), takže export po částech dává stejný děj.

Plynulý provoz v pozadí (auta v pruzích, tramvaje, děti na svahu bez jízdy) se za výraznou událost
nepočítá – běží i tak a hlídač mezi ně přidává lidské příhody.

| Událost | Kde | Min. odstup |
|---|---|---|
| pád chodce (varianty podle vah scény, i zachycené uklouznutí) | všude s chodci (kromě `falls.enabled: false`) | 90 s |
| trik / zaváhání na ledě | kluziště | 25 s / 60 s |
| úklid sněhu | scény s odklízením | 90 s |
| traktor s radlicí, shrnovák | Horské městečko, Zasněžená ulice | 120 s / 150 s |
| odjezd auta (ometání), vyproštění | Zasněžená ulice | 60 s / 420 s |
| sáňky, kůň se saněmi, jízda z kopce | podle scény | 100 / 120 / 20 s |
| tramvaj, pekař, kočárek, epizody | Tramvajová ulice | 90–120 s |
| sněhulák, koulovačka, sněhový anděl | zóny pro děti (rodina s dítětem) | 60 / 60 / 150 s |
| rukavice, chytání vloček | všude (vločky jen za sněžení) | 150 / 140 s |

## Nastavení (`project.director`)

```json
"director": { "gap": [35, 80], "maxSessions": 1, "live": { "enabled": true, "idle": 6, "fresh": 30 } }
```

- `gap` – pauza mezi sněhuláky / koulovačkami (výchozí zkráceno z 90–180 s na 35–80 s),
- `live.enabled: false` – hlídač vypnutý (původní chování),
- `live.idle`, `live.fresh` – jak dlouho smí být ticho / bez nové události.

Kluziště v pastelových scénách má navíc kratší interval prvků (`rink.events.trickEvery` 50–80 s místo 100–140 s).

## Měření (600 s simulace, podíl času s aspoň jednou výraznou událostí)

| Scéna | dřív (900 s) | teď | nejdelší ticho teď |
|---|---|---|---|
| Liberec – živý trh | 65 %, ticho až 101 s | 98 % | 6 s |
| Pastelové kluziště | 53 %, ticho až 102 s | 100 % | 1 s |
| Náměstí s radnicí | 42 %, ticho až 310 s | 88 % | 38 s |
| Tramvajová ulice | 100 %* | 94 % | 7 s |
| Zasněžená ulice | 100 %* | 99 % | 7 s |
| Horské městečko | 100 %* | 94 % | 7 s |
| Vánoční město | 98 %* | 98 % | 7 s |

\* dřívější měření počítalo i plynulý provoz (tramvaj, auta, bobování) – teď se počítají jen výrazné události,
proto čísla nejsou přímo srovnatelná; podstatné je nejdelší ticho a počet začátků.

Skript měření: `live2.mts` (scratchpad sezení) – simuluje scénu a počítá `notableNow` každou sekundu.
Scéna „Vánoční náměstí“ je starý základní test (3 postavy bez tras) – nic se v ní neděje i dál.
