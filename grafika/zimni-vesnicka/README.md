# Podklady – Živá zimní vesnička

- `zadani/` – zadání z balíčku v2 (beze změny).
- `pozadi-original.png` – původní malba 1448 × 1086; `pozadi.png` – vyretušovaná (`retus.py`: bez namalovaných postav).
- `*-scena.png` – rekvizity z balíčku (bench, fence, lamp, spruce, deciduous_tree) oříznuté na neprůhledný obsah (alfa > 40); rozměry a kotvy v `podklady.json`.
- `kour.py` – z `pozadi.png` vyřízne namalované dýmy (`kour-levy/stredni/pravy.png`, poloha v `kour.json`) a pod nimi doplní pozadí (`pozadi-bez-koure.png`, normalizovaná konvoluce okolí + zrno papíru); scéna kreslí dýmy jako vlnící se vrstvy.
  `python3 -I grafika/zimni-vesnicka/kour.py grafika/zimni-vesnicka/pozadi.png grafika/zimni-vesnicka`
- `maska-*.png` – masky hloubky z vyretušovaného pozadí (`masky.py`, poloha v `masky.json`).
Skripty spouštět z kořene repozitáře: `python3 -I grafika/zimni-vesnicka/masky.py`.
