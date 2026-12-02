# Harmonify v5 — Faza 3 — Deduplikacja wartości (`valuesLimitations`)

> Część [planu implementacji](./Harmonify%20v5%20—%20plan%20implementacji.md). Kontekst decyzji
> (D0–D5), fakty o Navidrome i model domenowy (w tym §4.3 semantyka deduplikacji) — w dokumencie
> głównym. Zależy od [Fazy 1](./Harmonify%20v5%20—%20Faza%201.md) i
> [Fazy 2](./Harmonify%20v5%20—%20Faza%202.md) (zestaw kategorii jest nośnikiem limitów);
> niezależna od [Fazy 4](./Harmonify%20v5%20—%20Faza%204.md).

**Wartość:** „Mogę znacząco powiększyć bibliotekę, a kategorie nie spuchną — nadal nie będzie
czterech openingów z tego samego anime."

---

## Brief pierwotny (przed rozpisaniem)

> ### Zakres
>
> - Definicja limitów: `selfLimit` na wartościach pola, `otherValuesLimit` na parach pól — zgodnie
>   ze strukturą z dokumentu v5.
> - Uruchomienie przy materializacji puli, przed startem gry.
> - **Sygnał ilościowy zamiast pełnego raportu**: wystarczy jedna liczba — „pula: 412 → 180 po
>   limitach" — plus ostrzeżenie przy zbyt małej puli na planowaną liczbę rund. Szczegółowy raport
>   odrzuceń (co wypadło, przez którą regułę, z jaką wartością) jest poza zakresem v5.
>   Uwaga: przy losowej kolejności cięcie jest za każdym razem inne, więc bez raportu jedynym
>   sposobem sprawdzenia „czy reguły robią to, co chcę" są testy silnika i ta jedna liczba —
>   akceptowalne na starcie, ale jeśli limity zaczną się zachowywać nieintuicyjnie, brak raportu
>   będzie pierwszą rzeczą, która zaboli.
> - Struktura danych przygotowana pod `exceptions`, bez ich implementacji.
> - Ostrzeżenie, gdy limity zredukowały pulę poniżej planowanej liczby rund.
>
> **Bramka wejścia:** D5 — zamknięta (§4.3 planu głównego).
>
> **Kryterium odbioru:** ustawiam „max 3 utwory z tego samego `work`, a w obrębie jednego `work`
> max 1 raz ten sam `grouping`", widzę raport odrzuceń i pulę zgodną z regułami.

**Rozstrzygnięcie napięcia z briefu:** „Zakres" odkłada szczegółowy raport odrzuceń, a „Kryterium
odbioru" go wymaga. **Wygrywa Zakres** — niesie uzasadnienie, a §7 planu głównego odkłada kształt
raportowania poza Fazę 5. Kryterium odbioru czytamy więc jako: *ustawiam limity, widzę sygnał
ilościowy („412 → 180") i pulę zgodną z regułami*. Weryfikowalność reguł zapewniają testy silnika
(§1), nie UI.

---

## Kontekst (co już jest po Fazie 2)

| Element | Gdzie | Czym jest dla Fazy 3 |
|---|---|---|
| `FieldBag = Record<string, string[]>` | `src/lib/categoryPredicate.ts` | to samo źródło wartości, na którym liczą się limity |
| `isBlank`, `foldCase` (prywatne) | `src/lib/categoryPredicate.ts` | semantyka „pustej wartości" i składania wielkości liter — **do wyeksportowania i ponownego użycia**, nie do przepisania |
| `materializePool(sources)` | `src/services/navidromeGameSource.ts` | tagi ∪ nakładka → `FrozenNavidromeTrack[]`; wyłączone utwory już odpadają |
| podgląd puli (debounce 500 ms) | `src/pages/local/setup/LocalSetupView.vue` | miejsce, w którym policzymy cięcie i sygnał ilościowy |
| druga materializacja przy „Play!" | `src/pages/local/stores/localGame.ts:212` | **znika** (decyzja 1) |
| zestaw kategorii (`categorySets`) i jego karta | `src/stores/categorySets.ts`, `src/pages/library/categories/components/CategorySetCard.vue` | **miejsce, w którym limity mieszkają i w którym się je definiuje** (decyzja 2) |
| `serialize/parseCategorySetsJSON` | `src/lib/categoryJson.ts` | format wymiany zestawu — rozszerzany o limity |
| `buildCoverageReport` | `src/lib/categoryCoverage.ts` | liczby stają się „po dedupie" — komentarz w pliku to zapowiada |

---

## Decyzje podjęte przed planem

| # | Pytanie | Wybór | Powód |
|---|---|---|---|
| 1 | Podgląd vs pula w grze | **Zamrożenie puli z podglądu** — `LocalSetupView` przekazuje gotową, zdeduplikowaną pulę do `createNavidromeGame`; store nie materializuje ponownie | Losowa kolejność cięcia sprawiłaby, że dwie niezależne materializacje dają dwie różne pule: ekran „180", gra 178, a bramka „Play!" przepuszczałaby setup, na którym start rzuca wyjątkiem o pustych kategoriach. Efekt uboczny: **znika drugi komplet requestów** do Navidrome |
| 2 | Gdzie mieszkają limity | **Wewnątrz zestawu kategorii** — tablica `valueLimitations` w wierszu zestawu, definiowana tam, gdzie buduje się zestaw. Bez osobnej encji, osobnej tabeli, osobnej podstrony i bez przypinania po nazwie | Zestaw kategorii jest bytem „konfiguracja konkursu": kategorie i reguły proporcji opisują tę samą rozgrywkę i mają się wersjonować razem, także w pliku JSON. Powtórzenie tego samego limitu w dwóch zestawach kosztuje tu mało — to trzy liczby, nie predykat |
| 3 | Zasięg | **Tylko tryb kategorii.** W trybie losowym nie ma zestawu, więc pula nie jest cięta | Konsekwencja decyzji 2, przyjęta świadomie. Cięcie nadal jest **globalne na całej puli i przed przypisaniem do kategorii** (§4.3) — zmienia się miejsce, w którym reguły są zapisane, nie moment ich działania |
| 4 | `exceptions` w edytorze | **Zachowywane nietknięte + znacznik „N exceptions (not applied)"** | Schemat je waliduje, silnik ignoruje, round-trip JSON → edycja → eksport nie gubi danych |
| 5 | Losowość | **Poza silnikiem** — `applyValuesLimitations` konsumuje kolejność, którą dostał; tasuje wywołujący | Czysta funkcja bez `Math.random()` jest deterministycznie testowalna, a testy są artefaktem dla v6 (§5.1 planu głównego). Nie powtarzamy wzorca z `categoryPool.ts`, gdzie `shuffle` siedzi w środku |
| 6 | Wielkość liter w licznikach | **Składana** (`foldCase`) — `work: ["Madoka"]` i `["madoka"]` to ten sam kubełek | Spójność z nieczułym na wielkość liter porównaniem w `categoryPredicate`; inaczej v6 cicho się rozjedzie |

> **Uwaga terminologiczna dla wykonawcy:** §3 planu głównego mówi „nie zapisujemy seeda losowania".
> Dotyczy to losowania **w rundzie** (Faza 4), nie deduplikacji. Decyzja 1 nie łamie tej zasady —
> nie zapisujemy seeda, tylko wynik cięcia, czyli dokładnie ten „snapshot puli zamrożony per gra",
> którego §3 wymaga.

---

## Kolejność realizacji (agenci)

Sekwencyjnie, każdy krok na wyjściu poprzedniego:

1. **Silnik + schematy** (§1, §2, §3) — czyste funkcje i Zod, bez UI.
2. **Wymiana JSON + serwis + store** (§4, §5).
3. **UI zestawu kategorii** (§6) — definiowanie limitów tam, gdzie buduje się zestaw.
4. **Spięcie z grą** (§7, §8, §9, §10) — cięcie w setupie, zamrożona pula, sygnał ilościowy.
5. **Dokumentacja** (§11).

---

## Plan techniczny (per-plik)

### 1. Silnik limitów — `src/lib/valuesLimitations.ts` (nowy)

Serce fazy i **artefakt dla v6** (§5.1 planu głównego). Zero importów z Vue, Dexie, `@/services`,
`@/stores`. Jedyne dozwolone importy: helpery i typy z `@/lib/categoryPredicate` oraz typy
z `@/db/schemas` (wzorzec `categoryPredicate.ts`, który re-eksportuje `CategoryMatch`).

```ts
export type { FieldLimitation, MultiValueMode, OtherValueLimit } from '@/db/schemas'

/** Wszystko, czego limity potrzebują od utworu: identyfikator i worek pól. */
export interface LimitedTrack { id: string, fields: FieldBag }

export interface LimitationOutcome<TTrack extends LimitedTrack> {
  /** Utwory wpuszczone, w kolejności, w jakiej przyszły na wejściu. */
  admitted: TTrack[]
  /** Wejście — do sygnału „412 → 180"; `admitted.length` to druga liczba. */
  totalIn: number
}

export function applyValuesLimitations<TTrack extends LimitedTrack>(
  tracks: TTrack[],
  limitations: FieldLimitation[],
): LimitationOutcome<TTrack>
```

**Semantyka — do spisania jako komentarz nad funkcją, bo to specyfikacja dla v6:**

- **Kolejność jest wejściem, nie decyzją funkcji.** Utwory rozpatrywane jeden po drugim w podanej
  kolejności; funkcja nie tasuje i nie sięga po `Math.random()`. Losowość wnosi wywołujący (§8).
- **Pusta lista limitów** (albo wpisy bez `selfLimit` i bez `otherValuesLimit`) → tożsamość:
  te same utwory, ta sama kolejność.
- **Wartości pola:** `bag[name] ?? []`, odfiltrowane z pustych (`isBlank` z `categoryPredicate`),
  składane `foldCase` **tylko do klucza licznika**. Powtórzone wartości po złożeniu liczą się raz.
- **`multiValue`** (`'all' | 'first'`, domyślnie `'all'`) — per wpis, osobno dla pola głównego
  i dla każdego wpisu `otherValuesLimit`. `'first'` bierze pierwszą **niepustą** wartość.
- **Brak wartości w polu X → wpis X w ogóle nie dotyczy tego utworu**: ani `selfLimit`, ani żadna
  para `otherValuesLimit`. (§4.3: „utwory bez wartości w polu: poza limitem".)
- **Brak wartości w polu Y** przy obecnym X → `selfLimit` nadal obciążany, żaden licznik pary nie
  powstaje i nic nie blokuje.
- **`selfLimit`:** licznik na złożonej wartości X. Utwór przechodzi, gdy **dla każdej** swojej
  wartości X licznik jest `< selfLimit`.
- **`otherValuesLimit[{ name: Y, limit }]`:** licznik na parze (złożone X, złożone Y), dla
  **każdej kombinacji** wartości X × wartości Y utworu. Przechodzi, gdy każda para ma `< limit`.
- **Wpuszczenie jest atomowe:** utwór wchodzi tylko wtedy, gdy **wszystkie** dotyczące go liczniki
  mają miejsce, i wtedy obciąża **wszystkie** naraz. Nigdy częściowo. To jest ta „obietnica limitu",
  której broni §4.3 odrzucając wariant „LUB".
- **Wielowartościowość obciąża wszystkie wartości** (`multiValue: 'all'`): `work: [Madoka, Nanoha]`
  dokłada do obu kubełków i wypada, gdy **którykolwiek** jest pełny.
- **Kilka wpisów w tablicy** (`work` i `album`) działa niezależnie — wszystkie muszą przepuścić.
- **`limit`/`selfLimit` równe 0** blokuje wszystko, co ma wartość w tym polu (`.int().min(0)`
  w schemacie, wartości ujemne odpada walidacja).
- **`exceptions` są ignorowane przez silnik.** Komentarz ma to mówić wprost i wskazywać, że to
  punkt rozszerzenia v5.x (§4.3 planu głównego).

**Testy — `src/lib/__tests__/valuesLimitations.spec.ts`.** To najcenniejszy artefakt fazy; każdy
przypadek osobno:

1. pusta lista limitów → tożsamość (te same obiekty, ta sama kolejność);
2. sam `selfLimit 3` na `work` → czwarty utwór z tym samym `work` wypada;
3. utwór **bez** `work` → przechodzi niezależnie od stanu liczników;
4. utwór z `work`, **bez** `grouping`, przy limicie pary → wchodzi i obciąża tylko `selfLimit`;
5. para `work × grouping, limit 1` → drugi `op` z tego samego `work` wypada, `ed` wchodzi;
6. `multiValue: 'all'`: `work: [A, B]` obciąża oba; wypada, gdy pełne jest **którekolwiek**
   (scenariusz crossovera z §4.3);
7. `multiValue: 'first'`: ten sam utwór obciąża wyłącznie `A`;
8. atomowość: utwór, który przechodzi `selfLimit`, ale nie przechodzi pary → **nie obciąża**
   `selfLimit` (kolejny utwór z tym `work` nadal wchodzi);
9. składanie wielkości liter: `["Madoka"]` i `["madoka"]` to jeden kubełek — i to samo dla
   wartości pola Y;
10. wartość pusta / sam whitespace → traktowana jak brak wartości;
11. dwa wpisy (`work` + `album`) — oba muszą przepuścić;
12. `selfLimit: 0` → wypada wszystko, co ma wartość, przechodzi wszystko bez wartości;
13. `exceptions` w danych → wynik identyczny jak bez nich — silnik ich nie czyta;
14. kolejność wejścia decyduje: te same dane w dwóch kolejnościach dają różne, ale poprawne cięcia
    (test na to, że funkcja **nie** tasuje);
15. `totalIn` = długość wejścia, także gdy nic nie wypadło.

### 2. Schematy — `src/db/schemas.ts`

Nowa sekcja obok schematów kategorii, komentarzem oznaczona jako struktura z dokumentu v5.
`FieldLimitation` jest **obiektem wartościowym wewnątrz zestawu**, nie wierszem tabeli — nie ma
więc `id` ani `createdAt`, a jego tożsamością jest `name` w obrębie jednego zestawu:

```ts
export const multiValueModeSchema = z.enum(['all', 'first'])

/** Wyjątki: walidowane i przechowywane, przez silnik świadomie ignorowane (v5.x). */
export const otherValueExceptionSchema = z.strictObject({
  value: z.string().min(1),
  limit: z.number().int().min(0),
})

export const otherValueLimitSchema = z.strictObject({
  name: z.string().min(1),
  limit: z.number().int().min(0),
  multiValue: multiValueModeSchema.optional(),
  exceptions: z.array(otherValueExceptionSchema).optional(),
})

export const fieldExceptionSchema = z.strictObject({
  value: z.string().min(1),
  selfLimit: z.number().int().min(0).optional(),
  otherValuesLimit: z.array(otherValueLimitSchema).optional(),
})

export const fieldLimitationSchema = z.strictObject({
  name: z.string().min(1),
  selfLimit: z.number().int().min(0).optional(),
  multiValue: multiValueModeSchema.optional(),
  otherValuesLimit: z.array(otherValueLimitSchema).optional(),
  exceptions: z.array(fieldExceptionSchema).optional(),
})
export type FieldLimitation = z.infer<typeof fieldLimitationSchema>
```

`categorySetSchema` niesie je wprost (decyzja 2):

```ts
export const categorySetSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  /** Reguły proporcji tnące pulę tej rozgrywki. Duplikat między zestawami jest OK. */
  valueLimitations: z.array(fieldLimitationSchema).default([]),
  createdAt: z.number(),
})
```

- `z.strictObject` w schematach limitów — z tego samego powodu, co przy `conditionSchema`:
  literówka w kluczu importowanego JSON-a ma być błędem wiersza, nie cicho zignorowanym polem.
- Schematy **nie są używane jako parsery** przy odczycie z Dexie (uwaga przy
  `frozenNavidromeTrackSchema`), więc `.default([])` nie odpali na istniejących wierszach —
  wszystko, co czyta to pole, pisze `set.valueLimitations ?? []`.

### 3. Baza — `src/db/index.ts`

**Bez zmian i bez nowej wersji.** `valueLimitations` to nieindeksowane pole istniejącej tabeli
`categorySets`, a Dexie takich pól nie deklaruje — zestawy sprzed tej fazy czytają się jako „brak
limitów" dzięki `?? []` z §2. Nie powstaje też test migracji.

### 4. Wymiana JSON — `src/lib/categoryJson.ts`

Zestaw kategorii jest nośnikiem limitów, więc format zestawu niesie je **inline**, w kształcie
z dokumentu v5:

```jsonc
{
  "name": "Konkurs 2026",
  "categories": ["Anime OP", "Anime ED"],
  "valueLimitations": [
    { "name": "work", "selfLimit": 3, "otherValuesLimit": [{ "name": "grouping", "limit": 1 }] }
  ]
}
```

- `categorySetJsonSchema` dostaje `valueLimitations: z.array(fieldLimitationSchema).default([])`.
  Pliki wyeksportowane w Fazie 2 (bez tego pola) wczytują się dalej — jako zestaw bez limitów.
- `serializeCategorySetsJSON` dopisuje pole, **przepisując `exceptions` bez zmian** i pomijając
  pola `undefined`; kolejność wpisów zachowana z bazy (posortowana po `name` przy zapisie, §6).
- Powtórzona `name` limitu w obrębie jednego zestawu → błąd tego wiersza, wzorcem duplikatu
  kategorii w `parseCategoriesJSON`.
- **Nie powstaje osobny plik/format dla samych limitów** — limit bez zestawu nie jest bytem.
- Testy dopisane do `src/lib/__tests__/categoryJson.spec.ts`: round-trip zestawu z limitami
  (w tym `exceptions` i `multiValue`); plik z Fazy 2 bez pola → pusta lista; nieznany klucz
  w limicie → błąd wiersza, reszta zestawów wchodzi; **struktura z dokumentu v5 wklejona jako
  fixture wczytuje się bez błędu** — to jest kontrakt formatu.

### 5. Serwis i store — `src/services/library.ts`, `src/stores/categorySets.ts`

```ts
// src/services/library.ts
export async function setCategorySetValueLimitations(setId: string, limitations: FieldLimitation[]): Promise<void>
```

- Zapis sortuje wpisy po `name` (stabilny eksport) i odrzuca duplikat `name` błędem — UI ma to
  złapać wcześniej, ale serwis jest ostatnią linią.
- `importCategorySets` przepisuje `valueLimitations` z pliku do wiersza zestawu.
- `addCategorySet` tworzy zestaw z `valueLimitations: []`.

`src/stores/categorySets.ts` — akcja `setValueLimitations(setId, limitations)` delegująca do
serwisu. Getter nie jest potrzebny: limity są polem wiersza, który store i tak trzyma
(`categorySets`), więc setup czyta `set.valueLimitations ?? []`.

### 6. UI — `src/pages/library/categories/components/`

Limity definiuje się tam, gdzie buduje się zestaw: w **rozwiniętej karcie zestawu**, pod listą
kategorii.

- **`CategorySetCard.vue`** — druga sekcja „Value limits" pod `CategorySetMemberList`:
  lista wierszy limitu z akcjami edit/delete i przycisk „Add limit". Nagłówek karty zyskuje drugi
  licznik („3 categories · 1 limit"), żeby po zwinięciu było widać, że zestaw tnie pulę.
- **`ValueLimitationList.vue` (nowy)** — wiersze: `work — self max 3`, pod spodem
  `└ grouping max 1`, badge `multiValue: first` gdy ustawione, oraz **znacznik ostrzegawczy
  „N exceptions (not applied)"** gdy wpis je niesie (decyzja 4). Kształt wzorowany na
  `CategorySetMemberList.vue`, ale bez strzałek kolejności — limity kolejności nie mają.
- **`ValueLimitationEditDialog.vue` (nowy)** — pole `name` (podpowiedzi z `useNavidromeTagIndex()`
  plus nazwy z `useOverlayFieldsStore`, jak w edytorze kategorii), `selfLimit` (`NumberField`,
  pusty = brak limitu), `multiValue` (`ToggleGroup` all/first), lista `otherValuesLimit`
  z przyciskiem „Add pair limit" (pole + limit + opcjonalny `multiValue`). Zapis oddaje **nowy
  obiekt z przepisanym `exceptions` z wejścia** i woła `categorySetsStore.setValueLimitations`
  z podmienioną/dopisaną pozycją. Nazwa pola już użyta w tym zestawie → błąd w dialogu.

**Uwaga do wykonawcy (regresja z 719c8eb, „editor fighting its own model"):** dialog nie edytuje
obiektu ze store'a przez referencję ani nie resetuje stanu w `watch`u na własnym modelu — kopiuje
wejście do lokalnego stanu przy otwarciu i oddaje nowy obiekt przy zapisie.

**Test `components/__tests__/ValueLimitationEditDialog.spec.ts`:** otwarcie wpisu z `exceptions`,
zmiana `selfLimit`, zapis → zapisany wpis ma **niezmienione `exceptions`**, a pozostałe limity
zestawu są nietknięte. To pilnuje decyzji 4.

**Bez nowej trasy, bez nowej podstrony, bez zmian w `LibraryHeader.vue`.**

### 7. Sygnał ilościowy — `src/pages/local/setup/components/LocalGameSettingsForm.vue`

Nowy prop `poolBeforeLimits: number` obok istniejącego `totalTracks` (od teraz: „po limitach").

- Suffiks przy „Rounds" zostaje `{{ totalTracks }} tracks`.
- Pod nim, **tylko gdy `poolBeforeLimits > totalTracks`**, linia `text-xs text-muted-foreground`:
  `{{ poolBeforeLimits }} → {{ totalTracks }} tracks after value limits`.
- Ostrzeżenie `text-destructive` z `TriangleAlert`, gdy `maxRounds !== null && totalTracks < maxRounds`:
  „Pool holds fewer tracks than the planned number of rounds." — konwencja `tooFewForRounds`
  z `CoverageReport.vue`, tyle że liczona na puli, a nie na kategorii.
- Przy `CategorySetPicker` jednolinijkowy podpis, gdy wybrany zestaw niesie limity:
  `Trims the pool: work ≤3, grouping ≤1` — host widzi, czym tnie, bez wchodzenia do biblioteki.
  Etykieta celowo nie brzmi „Category limits" — ta nazwa jest już zajęta przez
  `settings.categoryLimit` (none/no-streak/once), mechanizm niepowiązany.

### 8. Setup: cięcie i zamrożenie puli — `src/pages/local/setup/LocalSetupView.vue`

To jest miejsce, w którym wnosimy losowość (decyzja 5):

- `const activeLimitations = computed<FieldLimitation[]>(() => selectedCategorySet.value?.valueLimitations ?? [])`,
  gdzie `selectedCategorySet` to wiersz z `categorySetsStore` po `categorySetId`. W trybie losowym
  `categorySetId` jest pusty, więc lista jest pusta i cięcie jest tożsamością (decyzja 3).
- `const limitedPool = ref<FrozenNavidromeTrack[]>([])`, liczone przez
  `watch([pool, activeLimitations], ...)`:
  `applyValuesLimitations(shuffle(pool.value), activeLimitations.value)` → `admitted`.
  **`ref` + `watch`, nie `computed`** — wynik zależy od `Math.random()`, więc ma być policzony raz
  na zmianę wejścia i stabilny, a nie przeliczany przy każdym odczycie.
- `shuffle` — tasowanie Fishera–Yatesa. `categoryPool.ts` ma dziś swoje prywatne; **wyjąć je do
  `src/lib/shuffle.ts`** i użyć w obu miejscach zamiast kopiować (`categoryPool.ts` importuje,
  zachowanie bez zmian).
- `totalTracks` liczy `limitedPool`, nowy `poolBeforeLimits` liczy `pool`.
- `coverageReport` liczony na `limitedPool` — od tej chwili raport pokrycia jest po dedupie
  (§4.2 planu głównego).
- **Bramka gotowości podglądu** (warunek decyzji 1): `poolPending` ustawiane **natychmiast**
  (osobny, nieopóźniony `watch` na `selectedSources`) i zdejmowane, gdy debounce'owana
  materializacja się kończy. `canStart` dostaje `&& !poolPending`, a `startButtonText` nowy
  wariant `'Loading pool…'`. Bez tego przekazanie puli z podglądu mogłoby zamrozić nieświeży zbiór
  — to jest dokładnie ryzyko, przed którym ostrzega dzisiejszy komentarz w store'rze.
- `handleGameStart` przekazuje `limitedPool.value` do `createNavidromeGame`.

### 9. Store gry — `src/pages/local/stores/localGame.ts`

`createNavidromeGame(teams, settings, sources, categories, pool)` — **`pool: FrozenNavidromeTrack[]`
argumentem wymaganym**, a nie opcjonalnym z fallbackiem: dwie ścieżki materializacji to dokładnie
ten rozjazd, który decyzja 1 usuwa.

- Znika wywołanie `NavidromeGameSourceService.materializePool` i komentarz z linii ~212 —
  **zastąpiony** komentarzem mówiącym, dlaczego pula przychodzi z zewnątrz (spójność liczby
  pokazanej hostowi z pulą rozgrywaną, bramka `poolPending` po stronie widoku, jeden komplet
  requestów zamiast dwóch).
- `navidromeTracks` i `trackPoolState` budowane z przekazanej puli.
- Istniejący rzut `'No track in the selected sources matches any of the chosen categories'`
  **zostaje** jako obrona przed wywołaniem z pustą pulą, ale przestaje być ścieżką realną —
  widok gatuje na `hasPlayableCategories` liczonym na **tej samej** puli.
- Jedyny konsument to `LocalSetupView`; testy dotykające `createNavidromeGame` oraz
  `src/services/__tests__/navidromeGameSource.spec.ts` mogą wymagać aktualizacji sygnatury.

### 10. Raport pokrycia — `src/lib/categoryCoverage.ts`, `src/pages/local/setup/components/CoverageReport.vue`

- Komentarz „from Phase 3 on … these counts get smaller" przestaje być zapowiedzią — przepisać na
  stan faktyczny („liczby są po `valueLimitations` zestawu").
- `CoverageReport.vue`: przy stopce („X of Y tracks match no category") dopisać, że `Y` to pula
  **po limitach**, żeby host nie szukał różnicy między tą liczbą a wielkością playlisty.
- Logika `buildCoverageReport` bez zmian — dostaje po prostu krótszą listę.

### 11. Dokumentacja

- `CHANGELOG.md` sub-repa frontendu: deduplikacja wartości definiowana wewnątrz zestawu kategorii,
  rozszerzenie formatu JSON zestawów o `valueLimitations`, informacja że liczby w raporcie pokrycia
  są teraz po dedupie.
- `.claude/docs/` — jeśli istnieje opis modelu kategorii/biblioteki, dopisać akapit o limitach;
  nowego dokumentu nie tworzyć.

---

## Czego Faza 3 nie robi (zakres zamknięty)

- **Brak deduplikacji w trybie losowym** — limity jadą z zestawem kategorii, a tryb losowy zestawu
  nie ma (decyzja 3). Świadomie przyjęte.
- **Brak współdzielenia limitów między zestawami** — ten sam limit w dwóch zestawach to dwie kopie
  (decyzja 2). Zmiana w jednym nie propaguje się do drugiego.
- **Brak szczegółowego raportu odrzuceń** — co wypadło, przez którą regułę, z jaką wartością.
  Poza zakresem v5, propozycja w [Harmonify v6](./Harmonify%20v6.md). Zostaje jedna para liczb.
- **`exceptions` nieaktywne** — walidowane, przechowywane, eksportowane, ignorowane przez silnik.
- **Brak per-wartość `selfLimit`** i mechanizmu ratunkowego dla kategorii zbudowanej wokół jednego
  dzieła (§4.3: „albo limit na `work`, albo kategoria po `work`, nie oba naraz").
- **Brak sygnału o utworach pominiętych z powodu braku wartości** — poza zakresem v5, razem
  z resztą raportowania.
- **Brak zapisu definicji limitów w encji gry** — zamrażamy wynik cięcia, nie reguły.
- **Brak minimalnej odległości** — Faza 4, osobny mechanizm działający w rundzie (§4.4).
- **Bez zmian w `/game` (Spotify/multiplayer)** — D2, slice zamrożony.

---

## Weryfikacja

**Automatyczna** (z `harmonify-frontend/`):

```bash
pnpm lint:fix && pnpm type-check && pnpm vitest run
```

Nowe zestawy: `valuesLimitations.spec.ts`, `ValueLimitationEditDialog.spec.ts`, plus dopisane
przypadki w `categoryJson.spec.ts`. Musi dalej przechodzić bez zmian w treści
`categoryPool.spec.ts` — dowód, że wyjęcie `shuffle` niczego nie zmieniło.

**Ręczna — przejście kryterium odbioru** (Navidrome pod `http://localhost:4533`):

1. `/library/category-sets` → rozwinąć zestaw → „Add limit": pole `work`, `selfLimit` **3**, para
   `grouping` z limitem **1**. Zapis → wiersz pokazuje `work — self max 3` i `└ grouping max 1`,
   a nagłówek karty „N categories · 1 limit".
2. Export JSON zestawów → `"valueLimitations"` w kształcie z dokumentu v5. Dopisać w pliku
   `exceptions` do wpisu `work`, zaimportować → wiersz pokazuje „N exceptions (not applied)".
3. Edytować `selfLimit` na 2 w UI, zapisać, wyeksportować → **`exceptions` nadal w pliku**
   (decyzja 4), pozostałe limity zestawu nietknięte.
4. Import pliku zestawów wyeksportowanego przed tą fazą (bez `valueLimitations`) → wchodzi,
   zestaw bez limitów.
5. `/local/setup` → tryb **Categories** → źródło z kilkoma utworami tego samego `work` → wybór
   zestawu z limitem → przy „Rounds" pojawia się `N → M tracks after value limits`, `M < N`,
   a przy pickerze zestawu podpis `Trims the pool: work ≤3, grouping ≤1`.
6. Przełączyć zestaw na taki bez limitów → liczba wraca do `N`, linia „after value limits" znika.
7. Przełączyć tryb na **Random** → liczba to `N`, bez linii o limitach (decyzja 3).
8. Ustawić liczbę rund powyżej `M` → ostrzeżenie o zbyt małej puli.
9. Liczby w raporcie pokrycia są mniejsze niż przy tym samym zestawie bez limitów.
10. Kliknąć „Play!" bezpośrednio po zmianie źródeł → przycisk pokazuje „Loading pool…" i jest
    nieaktywny, dopóki podgląd nie jest gotowy (bramka decyzji 1).
11. „Play!" → w zakładce Network **nie ma** drugiego kompletu requestów do Navidrome, a liczba
    utworów w grze zgadza się z `M` z ekranu setupu.
12. Rozegrać partię do wyczerpania puli → nie pojawia się więcej niż 3 utwory z tego samego `work`
    ani dwa razy ten sam `grouping` w obrębie jednego `work`.
13. Utwory bez taga `work` (muzyka spoza anime/gier) są w puli mimo limitu na `work`.
