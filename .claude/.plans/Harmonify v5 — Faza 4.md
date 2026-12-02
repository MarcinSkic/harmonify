# Harmonify v5 — Faza 4 — Minimalna odległość + losowanie dynamiczne

> Część [planu implementacji](./Harmonify%20v5%20—%20plan%20implementacji.md). Kontekst decyzji
> (D0–D5), fakty o Navidrome i model domenowy (w tym §4.4 minimalna odległość, §5.1 uzasadnienie
> minimum ceremonii wobec przepisania silnika w v6) — w dokumencie głównym. Zależy od
> [Fazy 1](./Harmonify%20v5%20—%20Faza%201.md); niezależna od [Fazy 3](./Harmonify%20v5%20—%20Faza%203.md).

**Wartość:** „Gra sama pilnuje, żeby dwa openingi z tego samego anime nie poszły pod rząd."

## Zakres

- Wybór utworu w rundzie przestaje być „weź głowę listy wygenerowanej na starcie", a staje się
  wyborem kandydata z puli pod regułą minimalnej odległości (§4.4 planu głównego).
- Konfiguracja minimalnej odległości per pole (np. `work`: 5 rund), przenoszona wraz z zestawem
  kategorii — tak jak `valueLimitations` z Fazy 3.
- Zachowanie brzegowe: gdy nic nie spełnia reguły, bierzemy utwór najmniej łamiący reguły.
- **Liczniki kategorii bez zmian** — zostaje dzisiejsze „pozostałe w kategorii" (§4.4 planu
  głównego). Świadomie nie robimy tego w Fazie 4.
- Diagnostyka „dlaczego wybrano ten utwór" — zwracana przez silnik i opisana testami, bez UI.

**Kryterium odbioru:** przy odległości 5 na polu `work`, w rozegranej partii żadne dwa utwory
z tego samego `work` nie dzieli mniej niż 5 rund — chyba że kategoria się wyczerpała, i wtedy widać,
że system świadomie sięgnął po najdalszy.

**Drugie kryterium odbioru:** istniejące testy silnika (`trackPool.spec.ts`, `categoryPool.spec.ts`)
są dziś jedynym zapisem tego, jak losowanie ma się zachowywać. Faza 4 je przepisuje — świadomie,
per test: „ta reguła zostaje" / „ta się zmienia, bo X" (tabela w §4 poniżej). Przepisane mimochodem,
nikt nie stwierdzi, czy przebudowa zachowała dzisiejszą semantykę, czy po cichu ją zmieniła.

---

## 1. Decyzje wykonawcze

| # | Decyzja | Wybór i uzasadnienie |
|---|---|---|
| F4.1 | Gdzie mieszka konfiguracja | `minDistances: FieldMinDistance[]` w `CategorySet`, obok `valueLimitations`. Zestaw jest „konfiguracją konkursu": kategorie, reguły proporcji i reguły odległości wersjonują się razem, także w pliku JSON (uzasadnienie z Fazy 3, commit `29675d2`). |
| F4.2 | Tryb losowy | **Nie dostaje reguł odległości** — nie ma zestawu, więc nie ma skąd ich wziąć. Ta sama, świadomie przyjęta konsekwencja co w Fazie 3 („random mode has no set, so it plays the full pool"). `trackPool.ts` zostaje nietknięty; w tabeli §4 każdy jego test dostaje werdykt „zostaje". |
| F4.3 | Zgodność ze stanem starych gier | **Świeży start** (decyzja użytkownika). Bez migracji. `categoryPoolState` nie zmienia kształtu, więc gry zapisane wcześniej i tak się wczytają — po prostu nie mają zamrożonych reguł i grają dokładnie jak dziś. Gry z biblioteki lokalnej nie mają `fields`, więc ich worki są puste i reguła ich nie dotyczy. |
| F4.4 | Gdzie żyje losowość | Tam, gdzie dziś: `createCategoryPool` tasuje pulę raz (`shuffle`). `pickFromCategory` **nie** losuje — skanuje zapisaną (czyli losową) kolejność i przy remisie bierze pierwszy. Dzięki temu funkcja wyboru jest deterministyczna i testowalna, a wybór jest równomierny wśród remisujących kandydatów. „Dynamicznie" z §4.4 dotyczy *wyboru* (co rundę wiadomo dopiero wtedy, co jest zablokowane), nie kolejności. |
| F4.5 | `multiValue` dla odległości | Brak przełącznika — **wszystkie** wartości pola ograniczają, jak `multiValue: 'all'` w Fazie 3. Dodanie opcji później nie jest migracją. |
| F4.6 | Reguły zamrażane w grze | `LocalGame.minDistances` — zestaw można edytować w trakcie partii, a gra ma być samowystarczalna (§3 planu głównego, ten sam powód co snapshot puli). |

---

## 2. Semantyka — specyfikacja normatywna

To jest artefakt, z którego v6 odtworzy zachowanie w innym języku (§5.1 planu głównego). Trafia
w całości do docstringa `selectByMinDistance` i jest pokryta testami przypadek po przypadku.

**Historia** to worki pól (`FieldBag[]`) utworów już zagranych, od najstarszego. Kandydat trafiłby
na pozycję `history.length`.

**Odstęp (gap)** dla wartości `v` pola `F`: `history.length - i`, gdzie `i` to **ostatni** indeks
w historii, którego worek zawiera `v` w polu `F` (po zwinięciu wielkości liter). Brak trafienia →
`+∞`.

> Utwór zagrany bezpośrednio przed kandydatem ma odstęp `1`. `distance: 5` przepuszcza rundę 3
> i rundę 8, blokuje rundę 3 i rundę 7. `distance: 1` byłoby tożsamością — najmniejszy możliwy
> odstęp to `1` — i **dlatego** trwała konfiguracja wymaga `distance >= 2`
> (`fieldMinDistanceSchema`): `2`, czyli „nie pod rząd", to najciaśniejsza reguła, która cokolwiek
> robi. Sam silnik liczy dla dowolnej liczby i nie waliduje wejścia.

**Wynik (score)** kandydata: `min` po wszystkich parach (pole z reguł, wartość kandydata w tym polu)
z `gap - distance`. Utwór bez żadnej wartości w żadnym z pól reguł ma `+∞`.

**Kwalifikacja:** kandydat jest dopuszczalny ⟺ `score >= 0`. Wybrany zostaje **pierwszy dopuszczalny
w kolejności wejściowej**, a nie ten o najwyższym wyniku: kolejność wejściowa jest losowa (F4.4),
więc „pierwszy dopuszczalny" znaczy „równomiernie losowy spośród dopuszczalnych", podczas gdy
`argmax` systematycznie faworyzowałby wartość najdawniej graną i zabiłby losowanie.

Gdy **żaden** kandydat nie jest dopuszczalny, bierzemy `argmax score` — utwór najmniej łamiący
reguły. Remis rozstrzyga kolejność wejściowa (pierwszy wygrywa) — funkcja nigdy nie woła
`Math.random()`.

> Obie połowy to jedno porównanie: ranking `Math.min(score, 0)`. Dopuszczalni remisują na 0, więc
> wygrywa pierwszy; poniżej zera wygrywa najmniej ujemny.

Pozostałe reguły (spójne z `categoryPredicate.ts` i `valuesLimitations.ts`):

- Wartości puste/białoznakowe (`isBlank`) są pomijane; porównanie po `foldCase` (ordinal lowercase).
  Nazwa pola porównywana **dokładnie**.
- Pole nieobecne u kandydata → reguła tego pola go nie dotyczy (jak „utwory bez wartości poza
  limitem", §4.3 planu głównego).
- Wielowartościowy tag: **każda** wartość ogranicza; blokuje najciaśniejsza z nich.
- Pusta lista reguł to tożsamość: wybrany zostaje pierwszy kandydat w kolejności wejściowej.
- Zduplikowana `name` w `minDistances` jest odrzucana przed silnikiem (jak w Fazie 3 —
  dwa wpisy na `work` to dwie różne odpowiedzi na to samo pytanie, nie suma).

---

## 3. Podział na fazy i pliki

### Faza 4.A — silnik (czysta funkcja) + schemat

| Plik | Zmiana |
|---|---|
| `src/db/schemas.ts` | `fieldMinDistanceSchema` = `z.strictObject({ name: z.string().min(1), distance: z.number().int().min(2) })` (2, nie 1 — patrz §2) + typ `FieldMinDistance`; pole `minDistances: z.array(fieldMinDistanceSchema).default([])` w `categorySetSchema`; pole `minDistances: z.array(fieldMinDistanceSchema).optional()` w `localGameSchema`. |
| `src/lib/minDistance.ts` **(nowy)** | `selectByMinDistance<TTrack extends { fields: FieldBag }>(candidates, history: FieldBag[], rules): MinDistanceChoice<TTrack> \| undefined`. Zwraca `{ track, score, fallback, limiting, eligibleCount }`. Historię skanuje **raz**, budując `Map<pole, Map<wartość, ostatni indeks>>` — nie `O(kandydaci × historia)`. Docstring = §2 tego planu. Import `foldCase` / `isBlank` z `@/lib/categoryPredicate`, bez własnych kopii. |
| `src/lib/__tests__/minDistance.spec.ts` **(nowy)** | Case po case, wzorem `valuesLimitations.spec.ts`: pusta lista reguł = tożsamość; pusta lista kandydatów = `undefined`; odstęp liczony od **ostatniego** wystąpienia; przykład 3↔8 przechodzi / 3↔7 blokuje; `distance: 1` nie blokuje niczego (granica poniżej zakresu, który schemat dopuszcza); brak wartości = zawsze dopuszczalny; wielowartościowy tag blokowany przez najciaśniejszą wartość; zwijanie wielkości liter; puste wartości pomijane; kilka pól naraz; **fallback**: wszyscy zablokowani → `argmax score`, `fallback: true`, `eligibleCount: 0`; ranking fallbacku między polami o różnym `distance` (dlatego `gap - distance`, nie samo `gap`); remis → pierwszy z wejścia; `limiting` wskazuje parę (pole, wartość), która wyznaczyła wynik. |

### Faza 4.B — pule i wpięcie w grę

| Plik | Zmiana |
|---|---|
| `src/pages/local/engine/categoryPool.ts` | `pickFromCategory(state, categoryId, context?)`, gdzie `context = { fieldsById: Record<string, FieldBag>, minDistances: FieldMinDistance[] }` (domyślnie puste = dzisiejsze zachowanie). Buduje kandydatów `{ id, fields }` z puli kategorii, historię z `state.playedTrackIds` (kolejność zagrania), woła `selectByMinDistance`, usuwa wybrany ze **wszystkich** pul jak dziś. Zwraca dodatkowo `selection` (diagnostyka). `createCategoryPool` bez zmian. |
| `src/pages/local/engine/trackPool.ts` | Bez zmian funkcjonalnych; komentarz przy `pickRandom` mówiący, dlaczego tryb losowy nie ma reguł odległości (decyzja F4.2), żeby następny czytelnik nie szukał braku. |
| `src/pages/local/stores/localGame.ts` | `createNavidromeGame` przyjmuje `minDistances` i zamraża je w grze. `pickCategory` składa `context`: `fieldsById` z `g.navidromeTracks[id].fields ?? {}` (gry z biblioteki lokalnej → puste worki), `minDistances` z `g.minDistances ?? []`. `playSpecificTrack` zostaje wymuszeniem hosta — omija regułę, ale dopisuje utwór do `playedTrackIds`, więc **wchodzi do historii odległości**; to ma być napisane w komentarzu, nie wynikać przypadkiem. |
| `src/pages/local/setup/LocalSetupView.vue` | Przekazuje `selectedCategorySet?.minDistances ?? []` do `createNavidromeGame` — tylko w trybie kategorii, tą samą bramką co `activeLimitations`. |
| `src/pages/local/engine/__tests__/categoryPool.spec.ts`, `.../trackPool.spec.ts` | Przepisane wg tabeli §4. |

### Faza 4.C — konfiguracja: JSON, serwis, store, UI

| Plik | Zmiana |
|---|---|
| `src/lib/categoryJson.ts` | `minDistances` w `categorySetJsonSchema` (`.default([])`) i w `serializeCategorySetsJSON` (`set.minDistances ?? []`); `findDuplicateMinDistanceName` wzorem `findDuplicateLimitationName`; błąd wiersza przy duplikacie w `parseCategorySetsJSON`. |
| `src/lib/__tests__/categoryJson.spec.ts` | Round-trip z `minDistances`, import bez pola (→ `[]`), duplikat `name` jako błąd wiersza z indeksem. |
| `src/services/library.ts` | `setCategorySetMinDistances(setId, distances)` — odrzuca duplikat `name`, sortuje po `name` przed zapisem (stabilny eksport), wzorem `setCategorySetValueLimitations`. `addCategorySet` zapisuje `minDistances: []`; `importCategorySets` zapisuje `row.minDistances`. |
| `src/services/__tests__/library.spec.ts` | Duplikat odrzucony i wiersz nietknięty; sortowanie po `name`. |
| `src/stores/categorySets.ts` | `setMinDistances(setId, distances)` delegujące do serwisu. |
| `src/pages/library/categories/components/MinDistanceList.vue` **(nowy)** | Lista wpisów (`work — min 5 rund`) z edycją i usuwaniem, wzorem `ValueLimitationList.vue`. |
| `src/pages/library/categories/components/MinDistanceEditDialog.vue` **(nowy)** | `SuggestInput` na nazwę pola (podpowiedzi z `useNavidromeTagIndex` + `useOverlayFieldsStore`, jak w `ValueLimitationEditDialog.vue`) + `NumberField` na `distance` (min 1); walidacja `fieldMinDistanceSchema`, sprawdzenie duplikatu w obrębie zestawu. |
| `src/pages/library/categories/components/CategorySetCard.vue` | Sekcja „Minimum distance" pod „Value limits" + licznik w nagłówku karty. |
| `src/pages/library/categories/components/__tests__/MinDistanceEditDialog.spec.ts` **(nowy)** | Wzorem `ValueLimitationEditDialog.spec.ts`. |
| `.claude/docs/architectural_patterns.md` | Linia o `src/lib/minDistance.ts` obok linii o `valuesLimitations.ts`. |
| `CHANGELOG.md` | Wpis „Category sets can space out repeats" w konwencji poprzednich faz. |

**Poza zakresem** (i tak ma być w briefie dla implementera): `buildCoverageReport` nietknięty,
żadnego licznika „dostępne teraz" (§4.4 planu głównego zakazuje wprost), `exceptions` nadal
ignorowane, `LocalGameSettings` nie rośnie.

---

## 4. Tabela werdyktów dla istniejących testów silnika

Drugie kryterium odbioru. Każdy dzisiejszy `it(...)` ma tu wiersz.

### `trackPool.spec.ts` — wszystko zostaje

Tryb losowy nie ma zestawu kategorii, więc nie ma reguł odległości (F4.2). Plik zostaje bez zmian;
werdykt jest oświadczeniem, że to decyzja, a nie przeoczenie.

| Test | Werdykt |
|---|---|
| `createPool` — creates a pool with all tracks available | zostaje |
| `createPool` — handles an empty array | zostaje |
| `pickRandom` — picks a track and moves it to played | zostaje |
| `pickRandom` — does not mutate the original state | zostaje |
| `pickRandom` — exhausts all tracks after picking all | zostaje |
| `pickRandom` — throws when pool is exhausted | zostaje |
| `isExhausted` — false for a pool with available tracks | zostaje |
| `isExhausted` — true for an empty pool | zostaje |
| `isExhausted` — true after all tracks are picked | zostaje |

### `categoryPool.spec.ts`

| Test | Werdykt |
|---|---|
| `createCategoryPool` — groups tracks by category using the predicate | zostaje — budowa pul się nie zmienia |
| `createCategoryPool` — supports categories that union several values with `any` | zostaje |
| `createCategoryPool` — leaves a track matched by no predicate out of every pool | zostaje |
| `createCategoryPool` — pools the tracks a predicate matches on an absent field | zostaje |
| `createCategoryPool` — matches field values regardless of case | zostaje |
| `createCategoryPool` — creates empty pool for category with no matching tracks | zostaje |
| `createCategoryPool` — handles empty tracks array | zostaje |
| `createCategoryPool` — handles empty categories array | zostaje |
| `pickFromCategory` — picks a track from the given category | **zmienia się**: dziś „bierze głowę listy", od teraz „bierze kandydata wybranego przez `selectByMinDistance`". Bez `context` (bez reguł) wynik jest ten sam — i to właśnie asercja tego testu po przepisaniu |
| `pickFromCategory` — removes the picked track from ALL categories it belonged to | zostaje — i jest **powodem**, dla którego `pickFromCategory` nie może losować wewnątrz (F4.4): test wymusza kolejność `['t2','t1']` i liczy na to, że bez reguł wygrywa pierwszy z wejścia |
| `pickFromCategory` — keeps empty categories in the map (for UI display) | zostaje |
| `pickFromCategory` — does not mutate the original state | zostaje |
| `pickFromCategory` — throws when the category is empty | zostaje |
| `pickFromCategory` — throws when the category does not exist | zostaje |
| `getCategoryCounts` — returns counts keyed by categoryId | zostaje — liczniki bez zmian (zakres) |
| `getCategoryCounts` — includes exhausted categories with count 0 | zostaje |
| `isCategoryPoolExhausted` — false when any category has tracks | zostaje |
| `isCategoryPoolExhausted` — true when all categories are empty | zostaje |
| `isCategoryPoolExhausted` — true for an empty pool | zostaje |
| `isCategoryPoolExhausted` — true when the last multi-category track is played | zostaje |

### Nowe testy w `categoryPool.spec.ts`

- **bez reguł = dzisiejsza semantyka**: wybrany jest pierwszy kandydat w kolejności puli (to jest
  asercja, że przebudowa niczego po cichu nie zmieniła);
- z regułą `work: 3` pomija kandydata, którego `work` leciał 2 rundy temu, i bierze kolejnego;
- historia budowana z `playedTrackIds` w kolejności zagrania, także gdy utwór wszedł przez
  `playSpecificTrack`;
- utwór bez `fields` (gra z biblioteki lokalnej) jest zawsze dopuszczalny;
- wszystko zablokowane → wybrany najdalszy, `selection.fallback === true`.

### Scenariusz „przegranej partii" (kryterium odbioru nr 1)

Jeden test integracyjny na poziomie `categoryPool`: pula z kilku `work` po kilka utworów, reguła
`work: 5`, rozegrane N rund przez pętlę `pickFromCategory` → asercja, że w wynikowej sekwencji żadne
dwa utwory tego samego `work` nie stoją bliżej niż 5 pozycji, **dopóki** znajduje się dopuszczalny
kandydat; po wyczerpaniu — `selection.fallback === true` na tych rundach.

---

## 5. Weryfikacja

- `pnpm lint:fix`, `pnpm type-check`, `pnpm vitest run` na całym projekcie.
- Ręcznie: w bibliotece dodać zestawowi kategorii regułę `work → 5`, wyeksportować zestaw do JSON
  (reguła w pliku), zaimportować z powrotem (reguła wraca), rozegrać partię w trybie kategorii
  na źródle z powtarzającymi się `work` i sprawdzić, że te same dzieła się nie kleją.
