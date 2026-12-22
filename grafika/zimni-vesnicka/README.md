# Podklady – Živá zimní vesnička

- `zadani/` – zadání z balíčku v2 (beze změny).
- `pozadi-original.png` – původní malba 1448 × 1086; `pozadi.png` – vyretušovaná (`retus.py`: bez namalovaných postav).
- `*-scena.png` – rekvizity z balíčku (bench, fence, lamp, spruce, deciduous_tree) oříznuté na neprůhledný obsah (alfa > 40); rozměry a kotvy v `podklady.json`.
- `maska-*.png` – masky hloubky z vyretušovaného pozadí (`masky.py`, poloha v `masky.json`).
Skripty spouštět z kořene repozitáře: `python3 -I grafika/zimni-vesnicka/masky.py`.
