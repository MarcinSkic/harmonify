Tryb kategorii gdzie najpierw jednymi kategoriami zawężamy wybór i dopiero potem wybieramy właściwą kategorię (pierwsza wtedy jest mnożnikiem punktów). Np. przy filmach gracz wybiera łatwe -> akcji, albo średnie -> seriale, itd. Rozwiązałoby to taki problem że teraz ciężko urozmaicić konkurs niszowymi rzeczami bo gracz weźmie np. filmy akcji a tam się będzie natykał na giga niszowe rzeczy. Fajnie jakby kierunek był dowolny, to znaczy albo jak opisałem, najpierw poziom trudności i potem patrzy co dostępne, albo odwrotnie, wie że najlepiej czuje się w serialach to bierze je i podświetla mu się jakie poziomy trudności zostały. System należy napisać elastycznie tak żeby dało się stworzyć więcej niż 2 grupy (np. gatunek + poziom trudności + dekada). Tylko nie wiem co wtedy z punktacją zrobić, bo zawężanie kategorii raczej ułatwia niż utrudnia zgadnięcie. Można by też w sumie odwrócić zależność to znaczy kategorie poziomu trudności definiują pulę bazową (np. 30, 50, 70, 90) a potem każda dodana kategoria doprecyzowująca obniża o X (odejmuje albo dzieli, też do przemyślenia)

---

# Kategorie wielowymiarowe (category dimensions)

> Repo: `harmonify-frontend`, gałąź `feat/category-dimensions` (od `main` v5). Plan zatwierdzony 2026-12-02.

## Kontekst

Dziś zestaw kategorii to płaska lista. Gdy drużyna wybierze np. „Filmy akcji”, może trafić na bardzo
niszowe utwory, przez co trudno urozmaicić konkurs niszowymi rzeczami. Rozwiązaniem są **wymiary**:
zestaw dzieli kategorie na kilka równorzędnych wymiarów (np. trudność × gatunek × dekada), a drużyna
wybiera po jednej kategorii w każdym z nich, w dowolnej kolejności. Pula rundy to **część wspólna**
wybranych kategorii.

**Punktacja:** `punkty rundy = round(basePoints × Π multiplier wybranych kategorii)`.
`basePoints` należy do **zestawu**, żeby przy projektowaniu konkursu liczby od razu były dobrane.
`multiplier` należy do kategorii (domyślnie 1). Zaokrąglany jest tylko wynik końcowy, a dalej działa
dzisiejsza logika: połowa przy przejęciu i bonus `partialPoints`. Zestaw z jednym wymiarem gra jak dziś.

Ustalone decyzje:
- W każdym wymiarze trzeba wybrać dokładnie jedną kategorię.
- Wymiary są równorzędne, nie ma wymiaru bazowego.
- Limity `no-streak` i `once` liczą się per kombinacja.
- Stare gry w toku i stare pliki JSON (kategorii i zestawów) nie muszą działać.
- Picker: rzędy chipów z licznikami plus przycisk „Zagraj”. Przy jednym wymiarze klik od razu losuje, jak dziś.
- Migracja: istniejące zestawy dostają jeden wymiar i `basePoints = 10`, kategorie dostają
  `multiplier = points / 10` (bez `points` dostają 1), a niedokończone gry są usuwane.
- `settings.standardPoints` zostaje tylko dla trybu losowego.

Przyjęte ostrzeżenia: mnożniki szybko rosną (×2·×2·×2 = ×8), więc picker zawsze pokazuje wynik
kombinacji. Kategoria bez ustawionego mnożnika liczy się teraz jako ×1, czyli zawsze daje punkty
(dziś kategoria bez `points` nie miała punktów kategorii).

## Faza 1 — Model danych, migracja, serwis

**`src/db/schemas.ts`**
- `Category.multiplier: z.number().positive().default(1)` zastępuje `points`.
- `categoryDimensionSchema = z.strictObject({ id: z.uuid(), name: z.string().min(1) })`.
- `CategorySet.dimensions: z.array(categoryDimensionSchema).min(1)` (obiekt wartości w wierszu
  zestawu, jak `valueLimitations`) oraz `CategorySet.basePoints: z.number().positive().default(10)`.
- `CategorySetMember.dimensionId: z.uuid()`. `order` liczy się w obrębie wymiaru. Kategoria występuje
  w zestawie najwyżej raz, czyli w jednym wymiarze.

**`src/db/index.ts`: `db.version(8)`** bez zmian indeksów, z samym `upgrade`:
- `categories`: `multiplier = points / 10` albo 1, a potem `delete points`;
- `categorySets`: `dimensions = [{ id, name: 'Categories' }]`, `basePoints = 10`, a członkowie
  dostają `dimensionId` tego wymiaru;
- usuwa `localGames` o statusie innym niż `finished`;
- `gameResults` zostają bez zmian. Nadal się wyświetlają, bo `categoryName` i `categoryPoints` w rundzie zostają.

**`src/services/library.ts`** (CRUD; WIP v6 przenosi go później do `ContestService`):
- `addCategorySet` tworzy zestaw z jednym wymiarem i `basePoints = 10`;
- `updateCategorySet` obsługuje `basePoints`;
- nowe funkcje: `addDimension(setId, name)`, `renameDimension`, `removeDimension` (nie da się usunąć
  ostatniego; usuwa członków wymiaru);
- `addCategoryToSet(setId, dimensionId, categoryId)`, a `moveCategoryInSet` przesuwa tylko w obrębie wymiaru.
- `src/stores/categorySets.ts`: te same akcje plus `getDimensionsWithMembers(setId)`.
- `src/pages/library/categories/components/CategoryEditDialog.vue` i `CategoryCard.vue`: pole
  i wyświetlanie `×multiplier` zamiast punktów.

Testy: rozszerzenie `src/services/__tests__/library.spec.ts` i test migracji v8 w `src/db/__tests__/`
(wzór: `migration-v7.spec.ts`).

## Faza 2 — Formaty JSON

**`src/lib/categoryJson.ts`**
- Kategoria: `multiplier` (opcjonalne, domyślnie 1) zamiast `points`.
- Zestaw: pole `categories` zastępują
  ```json
  "basePoints": 50,
  "dimensions": [
    { "name": "Trudność", "categories": ["Łatwe", "Średnie", "Trudne"] },
    { "name": "Gatunek", "categories": ["Akcja", "Seriale"] }
  ]
  ```
- Błędy wiersza: brak wymiarów, powtórzona nazwa wymiaru, ta sama kategoria w dwóch wymiarach.
  Kontrole umieszczamy obok `findDuplicate*`.
- `serializeCategorySetsJSON` dostaje `set.dimensions`, `set.basePoints` i `members` z `dimensionId`.
  `importCategorySets`, `exportCategorySet` i `exportAllCategorySets` w `library.ts` przechodzą na nowy kształt.

Testy: spec `categoryJson` w `src/lib/__tests__/`.

## Faza 3 — Edytor zestawu

`src/pages/library/categories/components/`:
- `CategorySetCard.vue`: pole „Base points” obok nazwy zestawu, zapisywane przez `updateCategorySet`.
- `CategorySetMemberList.vue`: sekcja per wymiar z nazwą (edycja inline), przyciskiem usunięcia
  i listą członków (strzałki w obrębie wymiaru, przy kategorii `×multiplier`). Pod spodem przycisk
  „Dodaj wymiar”.
- `CategorySetCategoryPicker.vue` dostaje `dimensionId`: kategoria dodawana jest do konkretnego wymiaru.
  Lista wyklucza kategorie, które są już w dowolnym wymiarze zestawu.
- Przy zestawie z jednym wymiarem UI wygląda prawie jak dziś: jedna sekcja.

## Faza 4 — Silnik

**`src/pages/local/engine/categoryPool.ts`**: `categoryPools` per kategoria zostają. Dochodzą:
- `type FrozenDimension = { id, name, categories: Array<{ id, multiplier }> }`;
- `combinationCandidates(state, categoryIds)`: część wspólna pul, kolejność z pierwszej puli
  (zachowuje losowość z `createCategoryPool`, decyzja F4.4);
- `getCountsGiven(state, dimensions, selection)`: dla każdej kategorii liczba utworów pasujących do
  niej i do wybranych kategorii z **innych** wymiarów (liczniki chipów);
- `pickFromCategories(state, categoryIds, context)`: jak `pickFromCategory`, ale kandydaci pochodzą
  z części wspólnej, dalej przez `selectByMinDistance`. `pickFromCategory` znika.
- `isCategoryPoolExhausted(state, dimensions)`: wyczerpana, gdy nie ma utworu obecnego w co najmniej
  jednej puli **każdego** wymiaru;
- `combinationKey(categoryIds)` (posortowane id, złączone);
- `combinationPoints(basePoints, dimensions, categoryIds)` = `Math.round(basePoints × Π multiplier)`.

**`src/lib/categoryCoverage.ts`**: raport dostaje `dimensions`. `perCategory` niesie `dimensionId`
i `multiplier` zamiast `points`, a nowe pole `playable` liczy utwory pasujące do co najmniej jednej
kategorii w każdym wymiarze. `CoverageReport.vue` grupuje wiersze per wymiar.
`hasPlayableCategories` w setupie opiera się na `playable > 0`.

Testy: `engine/__tests__/categoryPool.spec.ts` (część wspólna, liczniki, wyczerpanie, punkty
z zaokrągleniem, przypadek jednego wymiaru jako regresja) oraz spec `categoryCoverage`.

## Faza 5 — Gra (store, setup, wyniki)

**`src/db/schemas.ts`**:
- `LocalGame`: `dimensions: FrozenDimension[]` i `basePoints` są zamrażane przy starcie, jak
  `minDistances`, więc edycja zestawu albo mnożników w trakcie partii jej nie zmienia.
  `currentCategoryIds: string[]` zastępuje `currentCategory`. W `categoryLimitUsedByTeams` wartości
  to klucze kombinacji.
- `RoundResult`: `categoryIds: string[]` zastępuje `categoryId`. `categoryName` to nazwa złożona
  („Średnie · Seriale”), `categoryPoints` to wynik `combinationPoints`.

**`src/pages/local/setup/LocalSetupView.vue`**: zamiast `selectedCategories` przekazuje wymiary
zestawu z kategoriami (`getDimensionsWithMembers`) i `basePoints` do raportu i do `createNavidromeGame`.

**`src/pages/local/stores/localGame.ts`**:
- `createNavidromeGame(…, dimensions, basePoints, …)`: pula z kategorii wszystkich wymiarów
  i zamrożenie konfiguracji;
- stan wyboru w rundzie `pickerSelection: Record<dimensionId, categoryId>` (tylko w pamięci, bez
  persystencji) z akcjami `selectInDimension` i `clearSelection`;
- `pickerDimensions` (computed): wymiary z kategoriami (nazwa z `categoriesStore`, mnożnik
  z zamrożenia), licznikami `getCountsGiven` i stanem „wyłączona”, zastępuje `allCategories`;
- `selectionPoints` (computed) to wynik kombinacji dla przycisku „Zagraj”;
- `pickCombination()` zastępuje `pickCategory`;
- limity: `no-streak` blokuje klucz ostatniej kombinacji drużyny, a `once` zbiera klucze i resetuje
  się po wyczerpaniu wszystkich kombinacji (iloczyn rozmiarów wymiarów);
- `currentCategoryInfo` zwraca nazwę złożoną i `combinationPoints`. `computeResult` i `ScoringForm`
  zostają bez zmian, bo dostają gotową liczbę punktów;
- `currentTrackMatchingCategories` wyklucza wszystkie `currentCategoryIds`;
- `playSpecificTrack`, `canAdvanceRound` i `startRound` używają nowego `isCategoryPoolExhausted`.

**`RoundBreakdownItem.vue`**: bez zmian, bo czyta `categoryName` i `categoryPoints`.

## Faza 6 — Picker w rundzie

**`src/pages/local/round/components/CategoryPicker.vue`**:
- przy jednym wymiarze siatka kart i klik, który od razu losuje, jak dziś. Badge pokazuje punkty
  kombinacji (`basePoints × multiplier`);
- przy kilku wymiarach jeden rząd chipów (shadcn `Toggle`/`Badge`) na wymiar: nazwa wymiaru, przy
  chipie `×multiplier` i licznik dla zawężonej puli, chip z licznikiem 0 jest wyszarzony. Wybór można
  zmieniać, a przycisk „Zagraj: Średnie · Seriale = 40” jest aktywny, gdy wybrane są wszystkie
  wymiary, kombinacja ma utwory i nie blokuje jej limit (wtedy pokazuje powód);
- `LocalRoundView.vue` przekazuje `pickerDimensions`, `pickerSelection` i `selectionPoints` oraz
  obsługuje zdarzenia `select` i `play`.

## Kolejność i zależności

F1 → F2 → F3 (edytor) i równolegle F4 (silnik, czyste funkcje) → F5 → F6. Każda faza kończy się
zielonym `pnpm lint:fix && pnpm type-check && pnpm vitest run`.

## Weryfikacja

- Testy jednostkowe z faz 1, 2 i 4, w tym regresja: zestaw z jednym wymiarem, `basePoints = 10`
  i mnożnikami po migracji daje te same pule, liczniki i punkty co dziś.
- Ręcznie, przez `pnpm dev` z Navidrome:
  1. stary zestaw po migracji gra jak wcześniej, z tymi samymi punktami;
  2. import JSON z dwoma wymiarami (`basePoints: 50`, Trudność ×0.5/×1/×2, Gatunek ×1/×0.8)
     i sprawdzenie raportu pokrycia w setupie;
  3. partia: wybór w dowolnej kolejności, liczniki się zawężają, „Zagraj” pokazuje wynik
     (np. 50 × 2 × 0.8 = 80), punkty w `ScoringForm` (pełne, połowa przy przejęciu) liczą się od niego;
  4. limit `once` per kombinacja;
  5. wynik zapisany i widoczny w `/results` z nazwą złożoną;
  6. eksport JSON kategorii i zestawu, a potem ponowny import, odtwarzają mnożniki, wymiary i `basePoints`.

## Uwaga o v6

Fazy 1 i 2 dotykają `library.ts`, `stores/categories.ts`, `stores/categorySets.ts` i przycisków JSON,
które WIP v6 1.1 (`feat/v6-faza-1-navidrome-only`) przenosi do `ContestService`. Przy powrocie do v6
trzeba zrobić rebase z ręcznym przeniesieniem nowych funkcji.
