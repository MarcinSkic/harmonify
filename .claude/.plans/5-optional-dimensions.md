# Wymiary opcjonalne (losowanie w wymiarze)

> Repo: `harmonify-frontend`, gałąź `feat/optional-dimensions` (od `main`). Kontynuacja
> [4-nested-categories.md](4-nested-categories.md). Plan z 2026-12-11.

## Kontekst

Dziś w każdym wymiarze zestawu trzeba wybrać dokładnie jedną kategorię. Docelowy przykład: quiz
filmowy z trzema wymiarami — Dekada (×1), Gatunek (×1), Popularność (Popularne ×0.7, Niepopularne
×1.3). Drużyna ma móc w wybranych wymiarach **wylosować** zamiast wybierać: dostaje mniej informacji,
a w zamian wymiar ma własny mnożnik za losowanie.

## Ustalone decyzje

- **Zestaw decyduje**, które wymiary są obowiązkowe, a które opcjonalne. Wszystkie mogą być
  opcjonalne — wtedy da się zagrać w pełni w ciemno.
- **Mnożnik za losowanie** (`skipMultiplier`) jest stały i ustawiany per wymiar (domyślnie ×1).
  Punkty rundy: `round(basePoints × Π mnożnik)`, gdzie dla wylosowanego wymiaru bierzemy
  `skipMultiplier`. Stawka jest znana przy wyborze i nie zależy od tego, jaki utwór wypadnie.
- **Zakres losowania:** wylosowany wymiar oznacza „dowolna kategoria **tego wymiaru**”, czyli sumę
  jego pul, a nie wszystkie utwory. Utwór, który nie pasuje do żadnej kategorii wymiaru (np. bez
  tagu roku albo z gatunkiem spoza listy), nadal nie gra. Dzięki temu:
  - pula konkursu nie zależy od tego, czy wymiar jest opcjonalny: `playable` w raporcie
    i `isCategoryPoolExhausted` się nie zmieniają;
  - po odsłonięciu każdy wymiar ma kategorię do pokazania.
- **Limity:** `80s+*` to inna kombinacja niż `80s+drama`. Pełna gra w ciemno (wszystkie wymiary
  wylosowane) jest zwolniona z `no-streak` i `once` — niczego nie blokuje i nie jest blokowana.
  Reset `once` liczy także kombinacje częściowe. Twórca konkursu ma używać `once` tylko tam, gdzie
  reset przychodzi dość często (jeden wymiar albo mało kategorii); nie zabezpieczamy tego w kodzie.
- **Losowanie jest jawne:** każdy opcjonalny wymiar ma jako **pierwszy kafelek** wyróżniony kafelek
  „Random”, z licznikiem i `×skipMultiplier`. Nie da się pominąć wymiaru przez przypadek.
- **Zakazana kombinacja:** kafelek blokowany przez limit dostaje czerwony wygląd (obok ikonki `Ban`).
- **Nagłówek rundy:** po wyborze `Round N | Team's turn | 80s · ? · Unpopular`.
- **Raport pokrycia** pokazuje przy opcjonalnym wymiarze średni mnożnik przy losowaniu, żeby
  organizator mógł świadomie dobrać `skipMultiplier`.

## Faza 1 — Model danych, migracja, JSON, edytor

**`src/db/schemas.ts`**
- `categoryDimensionSchema`: `optional: z.boolean().default(false)` oraz
  `skipMultiplier: z.number().positive().default(1)`.
- `frozenDimensionSchema`: to samo (zamrażane przy starcie gry, jak mnożniki kategorii).
- `LocalGame.currentSkippedDimensionIds: z.array(z.string()).default([])` — wymiary wylosowane
  w bieżącej rundzie. Rundę w pełni w ciemno (`currentCategoryIds` puste, wszystko wylosowane)
  odróżnia to od utworu wymuszonego przez prowadzącego (oba pola puste).
- `RoundResult.skippedDimensionIds: z.array(z.string()).optional()`. Komentarz przy
  `categoryIds` brzmi teraz: „wybrane kategorie w kolejności wymiarów; wylosowane wymiary są
  w `skippedDimensionIds`”.

**`src/db/index.ts`: `db.version(9)`** z samym `upgrade`: wymiary zestawów i zamrożone wymiary
niedokończonych gier dostają `optional: false`, `skipMultiplier: 1`. Dexie nie odpala domyślnych
wartości Zoda przy odczycie, więc bez migracji silnik zobaczyłby `undefined`.

**`src/lib/categoryJson.ts`**: wymiar w pliku zestawu dostaje opcjonalne pola
```json
{ "name": "Popularność", "optional": true, "skipMultiplier": 1, "categories": ["Popularne", "Niepopularne"] }
```
Brak pól oznacza wymiar obowiązkowy z ×1. Serializacja zapisuje `optional` i `skipMultiplier`
tylko wtedy, gdy różnią się od domyślnych, żeby stare pliki się nie zmieniały.

**`src/services/library.ts` + `src/stores/categorySets.ts`**: `updateDimension(setId, dimensionId,
patch)` — obok `renameDimension` albo zamiast niej, jeśli da się ją wchłonąć bez szumu.

**Edytor: `CategorySetDimensionSection.vue`**: przełącznik „Optional” i pole „Random ×” (widoczne,
gdy wymiar jest opcjonalny).

Testy: migracja v9 (wzór: `migration-v8.spec.ts`), `categoryJson.spec.ts` (round-trip z polami
i bez), `library.spec.ts`.

## Faza 2 — Silnik

**`src/pages/local/engine/categoryPool.ts`**

Wybór rundy pozostaje mapą `dimensionId → categoryId`. Dochodzi wartość `SKIP = '*'`, która oznacza
losowanie (id kategorii to UUID, więc nie koliduje). Wylosowany wymiar zawęża kandydatów do sumy pul
swoich kategorii.

- `combinationCandidates(state, dimensions, choice)`: część wspólna, gdzie wymiar z `SKIP` wnosi
  sumę pul. Kolejność nadal z pierwszej wnoszonej puli (decyzja F4.4). Jeśli pierwszy jest wymiar
  wylosowany, suma musi zachować losową kolejność: konkatenacja przetasowanych pul bez duplikatów
  nie jest jednorodna, więc wynik się tasuje (to jedyne miejsce, w którym tasujemy ponownie).
- `getCountsGiven(state, dimensions, selection)`: liczy też licznik kafelka „Random” każdego
  opcjonalnego wymiaru (klucz `*<dimensionId>`). Wybór `SKIP` w innym wymiarze zawęża jak każdy inny.
- `pickFromCategories(state, dimensions, choice, context)`: kandydaci z nowego
  `combinationCandidates`, poza tym bez zmian.
- `isCategoryPoolExhausted`: **bez zmian** (patrz „Zakres losowania”).
- `playableCombinations`: opcjonalny wymiar ma w drzewie dodatkową gałąź `SKIP` (suma pul).
  Kombinacja „wszystko wylosowane” jest pomijana, bo limity jej nie dotyczą.
- `combinationKey(dimensions, choice)`: posortowane tokeny — id kategorii, a dla wylosowanego wymiaru
  `*<dimensionId>`. Klucze pełnych kombinacji są takie same jak dziś, więc limity gier w toku działają
  dalej.
- `isFullyBlind(dimensions, choice)`: każdy wymiar wylosowany.
- `combinationPoints(basePoints, dimensions, choice)`: dla `SKIP` bierze `skipMultiplier`.

**`src/pages/local/engine/categoryLimits.ts`**
- `blockedCombinationKeys`: pełna gra w ciemno niczego nie blokuje. Ostatnia runda drużyny w ciemno
  nie wnosi klucza do `no-streak`. Runda bez kategorii i bez wylosowanych wymiarów (wymuszony utwór)
  nadal niczego nie blokuje.
- `recordOnceUsage`: nie jest wołane dla pełnej gry w ciemno (decyzja po stronie store).

**`src/lib/categoryCoverage.ts`**: `CoverageReport.dimensions[]` dostaje `optional`,
`skipMultiplier` i `averageMultiplier` = Σ(count × multiplier) / Σ count po kategoriach wymiaru,
liczone na utworach `playable`. To przybliżenie oczekiwanej stawki przy losowaniu; utwór pasujący
do kilku kategorii jednego wymiaru liczy się w każdej z nich (to samo zachowanie co `count`).

Testy (`categoryPool.spec.ts`, `categoryLimits.spec.ts`, `categoryCoverage.spec.ts`):
- regresja: zestaw bez opcjonalnych wymiarów daje te same kandydatury, liczniki, klucze i punkty;
- `80s+SKIP` daje utwory z 80s pasujące do dowolnej kategorii drugiego wymiaru, ale nie te bez
  żadnej kategorii;
- pełna gra w ciemno, w tym zestaw z jednym opcjonalnym wymiarem;
- `80s+*` i `80s+drama` to różne klucze, `once` i `no-streak` dla obu, zwolnienie gry w ciemno;
- punkty z `skipMultiplier` i zaokrągleniem;
- `averageMultiplier` w raporcie.

## Faza 3 — Store i nagłówek

**`src/pages/local/stores/localGame.ts`**
- `pickerSelection` przyjmuje `SKIP`. `_completeCombination` uznaje wymiar za wybrany, gdy ma
  kategorię albo `SKIP`; `SKIP` w wymiarze obowiązkowym jest odrzucany przez `selectInDimension`.
- `PickerDimension` dostaje `optional` i `random?: PickerRandomTile` (licznik, licznik bez zawężenia,
  `skipMultiplier`, `points`, `selected`, `disabledReason`) — kafelek „Random” liczony tak samo jak
  kafelek kategorii.
- `pickCombination` zapisuje `currentCategoryIds` (bez `SKIP`) i `currentSkippedDimensionIds`. Limit
  `once` nie zapisuje pełnej gry w ciemno. `startRound` i `playSpecificTrack` czyszczą oba pola.
- `currentCategoryInfo` jest zdefiniowane, gdy runda ma kategorie **albo** wylosowane wymiary. Nazwa
  złożona w kolejności wymiarów, wylosowany wymiar jako `?`: „80s · ? · Unpopular”, pełna gra
  w ciemno: „? · ? · ?”.
- `submitScores` zapisuje `skippedDimensionIds` w `RoundResult`.
- `currentTrackMatchingCategories` bez zmian — przy losowaniu właśnie tam widać, w co trafiono.

**`src/pages/local/layout/LocalGameLayout.vue`**: po `Team's turn` dochodzi `|` i
`currentCategoryInfo.displayName`, gdy jest zdefiniowane (rundy `playing` i `scoring`).

## Faza 4 — Picker

**`CategoryCard.vue`**
- `disabledReason === 'limit'`: czerwony kafelek (`border-destructive bg-destructive/10`,
  czerwona ikonka `Ban`), nadal klikalny w trybie wielu wymiarów (wybór w innym wymiarze może zdjąć
  blokadę). Dotyczy też trybu z jednym wymiarem.
- Wariant kafelka „Random” — osobny komponent `RandomCategoryCard.vue` albo prop na `CategoryCard`
  (wybór implementera, byle bez rozgałęzień w całym szablonie): przerywana ramka, ikonka `Dices`,
  podpis „Random”, `×skipMultiplier`, pierścień postępu z licznikiem.

**`CategoryPicker.vue`**
- Opcjonalny wymiar ma kafelek „Random” jako pierwszy w swoim rzędzie / siatce.
- Jeden wymiar, opcjonalny: kliknięcie „Random” od razu losuje, jak kliknięcie kategorii.
- Komunikat `incomplete`: „Pick a category or Random in every dimension”.

## Kolejność i zależności

F1 → F2 → F3 → F4. Czerwony kafelek (część F4) nie zależy od niczego i może wejść od razu.
Każda faza kończy się zielonym `pnpm lint:fix && pnpm type-check && pnpm vitest run`.

## Weryfikacja ręczna (`pnpm dev` z Navidrome)

1. Stary zestaw (bez nowych pól) gra jak wcześniej: te same pule, punkty, limity.
2. Import zestawu filmowego: Dekada i Gatunek obowiązkowe, Popularność opcjonalna z ×1. Raport
   pokazuje `averageMultiplier` dla Popularności.
3. Runda `80s · Drama · ?`: kafelek „Random” pierwszy, z licznikiem; „Play” pokazuje
   `base × 1 × 1 × 1`. W nagłówku `Round N | X's turn | 80s · Drama · ?`. Po odsłonięciu widać,
   czy utwór był popularny.
4. Zestaw ze wszystkimi wymiarami opcjonalnymi: pełna gra w ciemno działa wielokrotnie przy `once`
   i `no-streak`.
5. `no-streak`: drużyna gra `80s+*`, potem `80s+*` jest czerwone, `80s+Drama` nie.
6. Eksport i ponowny import zestawu zachowują `optional` i `skipMultiplier`.
7. Zapisany wynik w `/results` pokazuje nazwę z `?`.
