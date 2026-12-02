# Zpěváci koled

Pastelová kluziště (1–3): skupina pěti zpěváků stojí celou dobu u plotu vpravo od vánočního stromu
(vlevo od lampy, před dveřmi modrého domu), za hlavním chodníkem – kolemjdoucí procházejí před nimi.

| Postava | Role | Oblečení |
|---|---|---|
| Koledník s lucernou | lucerna na tyči (teplé světlo, kyv, svit na zemi) | zelený dvouřadý kabát, cylindr, dlouhá šála |
| Koledníce (vínová) | zpěvník | dlouhá sukně, kabátek, pelerína s kožešinovým lemem, čepec se stuhou |
| Koledník (cylindr) | zpěvník | modrý kabát, cylindr, šála |
| Koledníce (zelená) | zpěvník | pelerína, čepec |
| Dítě se zvonkem | mosazný zvonek (kmitne při zazvonění) | červený kabátek s pelerínou, čepice s bambulí |

**Chování** (čistá funkce času, `src/core/sim/carol.ts`): písně 38–50 s, mezi nimi pauza 8–12 s –
otočí list ve zpěvníku a rozhlédnou se. Při zpěvu se hlavy jemně pohupují v rytmu, dítě zvoní
v dobách, z úst častěji stoupá pára dechu a nad částí zpěváků občas vystoupá notička (zvuk ve videu
není). Zpěváci se nehýbou z místa (neuhýbají v davu, nedělají sociální gesta).

**Posluchači:** kolemjdoucí do ~7 m se během zpěvu často zastaví na 8–16 s a dívají se na skupinu
(stav „Poslouchá koledníky“); řídí to tichý režisér útulnosti (nejvýš N zastavených naráz). Za 15 min
~30 zastavení.

**Data:** postava s `routine: 'caroler'` a `carol: { x, y, role, dir, voice, outfit }`. Oblečení
`CAROL_OUTFITS` v `src/core/vector/outfit.ts` (cylindr / čepec / pelerína v `accessories.ts`),
rekvizity v `src/core/render/carolProps.ts`. Doplnění do dem: `npx tsx scripts/carolers.ts`;
uložené kopie dem si zpěváky převezmou při otevření. Panel Činnosti → 🎶 Zpěváci koled (role).
