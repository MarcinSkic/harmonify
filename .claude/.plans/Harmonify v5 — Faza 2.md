# Harmonify v5 — Faza 2 — Kategorie na metadanych (wariant 1)

> Część [planu implementacji](./Harmonify%20v5%20—%20plan%20implementacji.md). Kontekst decyzji
> (D0–D5), fakty o Navidrome i model domenowy (w tym §4.1 kategoria-jako-predykat, §4.2 raport
> pokrycia) — w dokumencie głównym. Zależy od [Fazy 1](./Harmonify%20v5%20—%20Faza%201.md).

**Wartość:** „Definiuję kategorię jako warunek na metadanych i przed grą widzę dokładnie, ile utworów
w niej wyląduje."

---

## Brief pierwotny (przed rozpisaniem)

> ### Zakres
>
> - Nowy model kategorii = predykat (§4.1 planu głównego), z edytorem bez pisania JSON-a.
> - Podpowiadanie dostępnych pól i wartości na podstawie `/api/tag`.
> - Raport pokrycia (§4.2 planu głównego).
> - **Format CSV dla kategorii predykatowych — pełnoprawny deliverable, nie dodatek** (CSV jest
>   źródłem prawdy, import/eksport to główna droga wprowadzania danych). Napięcie do rozwiązania:
>   dzisiejszy CSV ma płaską kolumnę `tagFilter`, predykat jest zagnieżdżony (`all`/`any`). Trzy
>   opcje: (a) płaski CSV — tylko koniunkcja `pole=wartość`, bez `any`/operatorów porównania;
>   (b) kolumna z mini-składnią tekstową; (c) porzucenie CSV na rzecz JSON dla kategorii.
> - Zachowanie punktacji i zestawów kategorii w nowym modelu.
> - Bez automatycznej migracji `tagFilter` → predykat (czysty start; konwersja ręczna z CSV).
> - Gra w trybie kategorii działa na predykatach.
>
> **Kryterium odbioru:** definiuję kategorię „Popularne Anime OP" jako `grouping = op AND popularity > 2`,
> wybieram playlistę, widzę „47 utworów kwalifikuje się", rozgrywam grę w kategorie.
>
> **Warunek architektoniczny:** ewaluacja predykatu to czysta funkcja bez zależności od Vue/Dexie,
> pokryta testami — v6 będzie musiał odtworzyć jej semantykę (§5.1 planu głównego), prawdopodobnie
> w innym języku.

**Rozstrzygnięcie napięcia z briefu:** wariant (a) odpadł jako niewystarczający — kryterium odbioru
`popularity > 2` wymaga operatora porównania, którego płaska koniunkcja `pole=wartość` nie wyrazi.
Wybrany wariant (c): **JSON zamiast CSV**, rozszerzony decyzją użytkownika także na **zestawy
kategorii**. Szczegóły w tabeli decyzji poniżej i w §8.

---

## Kontekst

Faza 1 dowiozła grę losową na Navidrome, ale **tryb kategorii jest dziś martwy**: `toDisplayTrack`
zwraca `tags: []`, `createNavidromeGame` w ogóle nie buduje `categoryPoolState`, a `LocalSetupView`
na sztywno startuje z `gameMode: 'random'` (z komentarzem „only starts working again once Phase 2
sources categories from Navidrome tags"). Równolegle Faza 1 świadomie odłożyła typowany rejestr pól
nakładki (§4.1.1 planu głównego) — `customFields` to dziś nietypowane pary klucz→wartość, których
nic nie czyta.

Faza 2 zamyka obie luki: kategoria przestaje być listą tagów starej biblioteki, a staje się
**predykatem na metadanych** (§4.1), liczonym na sumie tagów Navidrome i pól nakładki. Przed startem
gry prowadzący widzi **raport pokrycia** (§4.2) — ile utworów wpadnie do której kategorii.

**Warunek architektoniczny (§5.1):** ewaluacja predykatu to czysta funkcja bez zależności od
Vue/Dexie/Navidrome, pokryta testami — v6 odtworzy jej semantykę prawdopodobnie w innym języku.

---

## Fakty zweryfikowane na żywej instancji Navidrome

Faza 0 odłożyła `/api/tag` i `/api/song` z filtrami do Fazy 2, nie sprawdzając ich kształtu.
Sprawdzone teraz bezpośrednio (Navidrome użytkownika, 4826 utworów, 1543 albumy, 31 playlist):

| Fakt | Wynik |
|---|---|
| `GET /api/song?album_id=<id>` | zwraca pełne wiersze **z mapą `tags`** |
| `GET /api/playlist/<id>/tracks` | zwraca wiersze **z mapą `tags`** |
| `GET /api/tag` | `[{ id, tagName, tagValue }]`, 7436 wierszy; **brak licznika utworów** |
| Nazwy tagów w bibliotece | m.in. `work`, `grouping`, `musicbrainz_workid`, `genre`, `mood` |
| `_end=0` | brak limitu — zwraca komplet (7436 tagów, 4826 utworów); `x-total-count` w nagłówku |
| Join album: Subsonic `song.id` vs natywne `song.id` | **identyczne** (zbiory równe) |
| Join playlisty | natywne `id` to **numer porządkowy wpisu** (`"1"`), song id siedzi w **`mediaFileId`** |
| Wartości tagów | mieszana wielkość liter (`grouping: ["ED"]` obok `["op"]`) |

Dwie konsekwencje projektowe wynikają wprost z tej tabeli i są rozwinięte niżej: **pułapka
`mediaFileId`** (§4) i **porównania nieczułe na wielkość liter** (§1).

---

## Decyzje podjęte przed planem

| Decyzja | Wybór | Uzasadnienie |
|---|---|---|
| Format wymiany kategorii | **JSON zamiast CSV** (decyzja użytkownika) | predykat zapisany 1:1 jak w §4.1, bez własnej gramatyki do utrzymania. Zamyka pozycję „Format CSV kategorii predykatowych" z §7 planu głównego |
| Format wymiany **zestawów** kategorii | **JSON zamiast CSV** (decyzja użytkownika) | zestaw to nazwa + **uporządkowana lista** kategorii — struktura zagnieżdżona, którą CSV wyrażał płasko, powtarzając `setName` w każdym wierszu i niosąc jawną kolumnę `order`. W JSON-ie kolejność to pozycja w tablicy, a `order` znika jako byt. **Nakładka utworów zostaje w CSV** — to płaska tabela wierszy z kolumnami dynamicznymi, czyli dokładnie to, do czego CSV jest dobry (i pozostaje edytowalna w arkuszu, zgodnie z „CSV źródłem prawdy") |
| Stara ścieżka `Track`-owa | **usunąć martwy kod** (decyzja użytkownika) | `LocalSetupView` woła wyłącznie `createNavidromeGame`; `localGame.createGame` jest nieosiągalne z UI |
| Gramatyka predykatu | **jeden poziom, bez zagnieżdżeń**: `{ all: [...] } \| { any: [...] }` | §4.1 wymaga „upodobnienia się" do `.nsp`, nie implementacji jej gramatyki. Bez rekurencji: brak `z.lazy`, edytor to płaska lista wierszy, cel do przepisania w v6 zostaje mały |
| Skąd tagi dla puli | **Subsonic na kształt utworu + natywne API tylko na mapę tagów**, join po song id | Subsonic (stabilny kontrakt) nadal daje `title`/`artist`/`coverArt`/`musicBrainzId`/`duration`/`track` — zero remapowania nazw pól. Natywne API (niestabilne) zwraca wyłącznie projekcję `{ id, tags }`, którą **dzisiejszy `nativeSongSchema` parsuje bez zmian**. Utrzymuje zasadę Fazy 0: minimalna powierzchnia niestabilnego API |
| Ewaluator a rejestr pól | **ewaluator nie zna rejestru** | koercja zależy od **operatora**, nie od typu pola z tabeli: `gt`/`lt`/`inTheRange` zawsze próbują liczby, `is`/`contains` zawsze tekstu. v6 przepisuje jedną czystą funkcję na `Record<string, string[]>`, nie funkcję plus tabelę |
| Licznik dopasowań w edytorze | **usunięty** | `/api/tag` nie ma licznika utworów, a liczenie w całej bibliotece wymagałoby ściągnięcia 4826 wierszy przy każdym naciśnięciu klawisza. Kryterium odbioru stawia licznik **po wyborze playlisty** — czyli w raporcie pokrycia (§4.2), i tam trafia |

---

## Kolejność realizacji (agenci)

Sekwencyjnie, każdy krok na wyjściu poprzedniego:

1. **Silnik + schematy + migracja** (§1, §2, §3) — czyste funkcje i schematy Zod, bez UI.
   Testowalne same w sobie.
2. **Dostęp do Navidrome + materializacja** (§4, §5) — worki pól docierają do zamrożonej puli.
3. **Rejestr pól + edytor kategorii + JSON** (§6, §7, §8) — biblioteka.
4. **Silnik puli + setup + raport pokrycia + gra** (§9, §10, §11) — spina całość, domyka kryterium odbioru.
5. **Sprzątanie martwego kodu + dokumentacja** (§12, §13).

---

## Plan techniczny (per-plik)

### 1. Ewaluator predykatu — `src/lib/categoryPredicate.ts` (nowy)

Serce fazy i **artefakt dla v6** (§5.1). Zero importów z Vue, Dexie, `@/services`, `@/stores`.

```ts
export type FieldBag = Record<string, string[]>   // nazwa pola → wartości (tag wielowartościowy)

export type Condition =
  | { is: Record<string, string> }
  | { isNot: Record<string, string> }
  | { gt: Record<string, number> }
  | { lt: Record<string, number> }
  | { contains: Record<string, string> }
  | { inTheRange: Record<string, [number, number]> }
  | { isMissing: Record<string, boolean> }
  | { isPresent: Record<string, boolean> }

export type CategoryMatch = { all: Condition[] } | { any: Condition[] }

export function matchesCategory(bag: FieldBag, match: CategoryMatch): boolean
```

Semantyka — do spisania jako komentarz nad funkcją, bo to specyfikacja dla v6:

- **Wielowartościowość:** pole ma listę wartości; operator pozytywny (`is`, `gt`, `lt`, `contains`,
  `inTheRange`) pasuje, gdy pasuje **którakolwiek** wartość. Spójne z §4.3 planu głównego
  („predykat `is: {grouping: "op"}` pasuje, gdy którakolwiek wartość to `op`").
- **`isNot`** to negacja `is` po całej liście: pasuje, gdy **żadna** wartość nie jest równa operandowi.
  Pole nieobecne → `isNot` pasuje.
- **Porównania tekstowe są nieczułe na wielkość liter** (`is`, `isNot`, `contains`). To wymóg,
  nie detal: biblioteka ma `grouping: ["ED"]` obok `["op"]`, a kryterium odbioru pisze `grouping = op`.
- **Koercja po operatorze, nie po typie pola:** `gt`/`lt`/`inTheRange` próbują `Number(value)` na
  każdej wartości i **pomijają** te, które dają `NaN` lub pusty string. `is`/`contains` porównują
  tekstowo. Ewaluator nigdy nie zagląda do rejestru pól.
- **`inTheRange`** — obustronnie domknięty.
- **`isMissing`: `true`** pasuje, gdy pole jest nieobecne **lub** ma wyłącznie puste wartości;
  `isPresent: true` to jego negacja. Wariant z `false` jest odwrotnością (symetria z `.nsp`).
- **Warunek z pustą mapą pól albo z więcej niż jednym polem** → wyjątek przy parsowaniu schematu
  (patrz §3), nie ciche przepuszczenie.
- **`all: []`** pasuje do wszystkiego, **`any: []`** do niczego (konwencja logiczna); schemat i tak
  wymaga `.min(1)`, więc to tylko domknięcie definicji.

Testy `src/lib/__tests__/categoryPredicate.spec.ts` — każdy operator osobno, plus przypadki brzegowe,
które v6 musi odtworzyć: wartość niepusta ale nieliczbowa przy `gt`; tag wielowartościowy gdzie pasuje
druga wartość; `isNot` na polu nieobecnym; różnica wielkości liter; `inTheRange` na granicy; pusty
string jako wartość przy `isMissing`; koniunkcja `grouping is op` + `popularity gt 2` z kryterium odbioru.

### 2. Raport pokrycia — `src/lib/categoryCoverage.ts` (nowy)

Też czysta funkcja, §4.2 wymaga czterech liczb.

```ts
export interface CoverageCategory { id: string, displayName: string, match: CategoryMatch, points?: number }
export interface CoverageTrack { id: string, fields: FieldBag }

export interface CategoryCoverage {
  categoryId: string
  displayName: string
  count: number
  /** count < plannedRounds — ostrzeżenie „za mało utworów na planowaną liczbę rund" */
  tooFewForRounds: boolean
}
export interface CoverageReport {
  total: number
  perCategory: CategoryCoverage[]
  matchedByNone: number
  matchedByMultiple: number
}

export function buildCoverageReport(
  tracks: CoverageTrack[],
  categories: CoverageCategory[],
  plannedRounds: number | null,
): CoverageReport
```

`plannedRounds === null` (rundy nieograniczone) → `tooFewForRounds` zawsze `false`.
Testy `src/lib/__tests__/categoryCoverage.spec.ts`: utwór w zerze/jednej/wielu kategoriach, pusta lista
kategorii, ostrzeżenie o rundach.

> Komentarz w pliku: od Fazy 3 te liczby będą **po dedupie** i zaczną być mniejsze — to poprawne
> zachowanie, nie regres (§4.2 planu głównego).

### 3. Schematy i migracja — `src/db/schemas.ts`, `src/db/index.ts`

**`src/db/schemas.ts`:**

- `conditionSchema` — unia ośmiu wariantów, każdy `z.object({ <op>: z.record(...) })`.
  Walidacja **dokładnie jednego klucza pola** w mapie warunku (`.refine(m => Object.keys(m).length === 1)`).
- `categoryMatchSchema = z.union([z.object({ all: z.array(conditionSchema).min(1) }), z.object({ any: z.array(conditionSchema).min(1) })])`.
- Typy `Condition`/`CategoryMatch` z §1 **inferowane z tych schematów** (`z.infer<>`) i re-eksportowane
  z `categoryPredicate.ts` — zasada „schema-first types" z CLAUDE.md. `categoryPredicate.ts` importuje
  typ z `@/db/schemas` (sam typ, `import type` — bez runtime'owej zależności od Dexie).
- `categorySchema`: **`tagFilter` usunięty, `match: categoryMatchSchema` dodany.**
- **`overlayFieldSchema` (nowe)** — minimalny rejestr pól nakładki z §4.1.1:
  ```ts
  z.object({ name: z.string().min(1), type: z.enum(['text', 'number']), createdAt: z.number() })
  ```
  Bez aliasów, bez reguł walidacji wartości — tylko nazwa i typ.
- **`frozenNavidromeTrackSchema`: `fields: z.record(z.string(), z.array(z.string())).default({})`** —
  worek pól ląduje w zamrożonej puli gry (jest częścią `localGameSchema`, więc musi mieć schemat).
  `.default({})` sprawia, że gry sprzed Fazy 2 dalej się parsują.

**`src/db/index.ts` — `db.version(7)`:**

```ts
db.version(7)
  .stores({
    categories: 'id, &displayName',   // *tagFilter zniknął — indeks po skasowanym polu
    overlayFields: 'name',
  })
  .upgrade(async (tx) => { /* patrz niżej */ })
```

Zachowanie upgrade'u — **„czysty start", zgodnie z „Bez automatycznej migracji `tagFilter` → predykat"**:

- Stare kategorie **nie dają się przemapować**: `tagFilter` trzymał tagi *starej biblioteki* Harmonify,
  a nie nazwy pól Navidrome — nie ma z czego wyprodukować `<pole> <operator> <wartość>`. Wiersze
  kategorii są więc **kasowane**, razem z wskazującymi na nie `categorySetMembers` (puste zestawy
  zostają — to nazwane byty użytkownika).
- **Gier się nie kasuje.** Niedokończona gra w trybie kategorii sprzed migracji przestanie pokazywać
  kategorie (`allCategories` nie znajdzie ich po id) i będzie nie do dokończenia — to skutek do
  odnotowania w CHANGELOGu, nie powód do destrukcyjnej migracji. W praktyce zbiór jest pusty: Faza 1
  startowała każdą grę z `gameMode: 'random'`.
- Zapisane wyniki (`gameResults`) są nietknięte — trzymają zdenormalizowane nazwy kategorii.

### 4. Dostęp do Navidrome — `src/services/navidrome/`

**`schemas.ts`:**
- `nativeSongSchema` zostaje **bez zmian** (`{ id, tags }.loose()`) i obsługuje `/api/song?album_id=`.
- **`nativePlaylistTrackSchema` (nowy)** — osobny schemat, bo `/api/playlist/<id>/tracks` zwraca
  `id` = numer porządkowy wpisu, a song id siedzi w `mediaFileId`:
  ```ts
  z.object({ mediaFileId: z.string(), tags: z.record(...).default({}) }).loose()
  ```
  > **To jest pułapka cichej awarii.** Gdyby użyć tu `nativeSongSchema`, parsowanie przeszłoby bez
  > błędu (`id: "1"`, `tags` obecne), join po `id` nie trafiłby w nic, worki pól byłyby puste i raport
  > pokrycia pokazałby same zera — bez jednego komunikatu o błędzie. Zweryfikowane na żywej instancji.
- `nativeTagSchema` — `z.object({ id: z.string(), tagName: z.string(), tagValue: z.string() }).loose()`.

**`native.ts`** (rośnie z dwóch wywołań do czterech; komentarz nagłówkowy do zaktualizowania):
- `getAlbumSongTags(albumId): Promise<Map<string, Record<string, string[]>>>` —
  `GET /api/song?album_id=<id>&_end=0`, `z.array(nativeSongSchema)`, klucz `song.id`.
- `getPlaylistSongTags(playlistId): Promise<Map<string, Record<string, string[]>>>` —
  `GET /api/playlist/<id>/tracks?_end=0`, `z.array(nativePlaylistTrackSchema)`, klucz **`mediaFileId`**.
- `getTagIndex(): Promise<Map<string, string[]>>` — `GET /api/tag?_end=0`, grupuje `tagValue` po
  `tagName`, wartości unikalne i posortowane. Zasila podpowiedzi w edytorze.
- `_end=0` oznacza „bez limitu" (zweryfikowane). Dla pewności każda z tych funkcji porównuje długość
  odpowiedzi z nagłówkiem `x-total-count` i **loguje ostrzeżenie**, gdy są rozbieżne — tanie
  zabezpieczenie przed zmianą domyślnej paginacji w nowszym Navidrome. Wymaga wystawienia
  z `client.ts` wariantu `nativeFetch` oddającego też nagłówki (albo dodania opcjonalnego
  `onHeaders`-callbacku) — do wyboru przez implementującego, byle bez duplikowania obsługi błędów.
- `index.ts` (barrel) — eksport nowych funkcji i typów.

### 5. Materializacja puli — `src/services/navidromeGameSource.ts`

- `FrozenNavidromeTrack` zyskuje **`fields: Record<string, string[]>`**.
- `materializePool`: dla każdego źródła obok dzisiejszego `getAlbum`/`getPlaylist` (Subsonic — kształt
  utworu) woła odpowiednio `getAlbumSongTags`/`getPlaylistSongTags` (natywne — mapa tagów) i łączy po
  song id. Oba wywołania per źródło mogą pójść równolegle (`Promise.all`).
- **Scalenie worka pól** (§4.1.1): `fields = { ...tagiNavidrome, ...polaNakładki }` — **nakładka
  wygrywa przy kolizji nazw**, bo jest bardziej lokalna i świadomie nadana. `customFields` nakładki
  to `Record<string, string>`, więc każda wartość opakowywana w jednoelementową tablicę.
- Utwory wyłączone w nakładce odpadają jak dziś, przed budową worka.
- Gdy natywne API zawiedzie (`NavidromeError`), materializacja **nie wywala się** — worki pól zostają
  puste, a wywołujący dostaje informację, że tagi są niedostępne (degradacja do trybu losowego jest
  wymienioną mitygacją w §6 planu głównego). Sygnalizacja: pole `tagsUnavailable: boolean` na wyniku
  `materializePool` (zmiana sygnatury na `Promise<{ tracks: FrozenNavidromeTrack[], tagsUnavailable: boolean }>`)
  — aktualizuje to dwa miejsca wywołania (`LocalSetupView`, `localGame`).

Test `src/services/__tests__/navidromeGameSource.spec.ts` (istnieje) — dopisać: join albumu po `id`,
join playlisty po `mediaFileId`, wygrana nakładki przy kolizji nazw, `tagsUnavailable` przy błędzie
natywnego API.

### 6. Rejestr pól nakładki — `src/services/libraryOverlay.ts`, `src/stores/`, UI biblioteki

Minimalny zakres z §4.1.1: nazwa + typ + ostrzeżenie o kolizji.

- `src/services/libraryOverlay.ts` — `listOverlayFields()`, `upsertOverlayField(name, type)`,
  `deleteOverlayField(name)` na nowej tabeli `db.overlayFields`. Kasowanie pola z rejestru **nie**
  rusza wartości w `customFields` utworów (rejestr to słownik, nie właściciel danych).
- `src/stores/overlayFields.ts` (nowy store, wzorzec `stores/categories.ts`: `useLiveQuery` +
  cienkie opakowanie serwisu) + eksport z barrela `@/stores`.
- UI: sekcja zarządzania polami w widoku biblioteki Navidrome (tam gdzie Faza 1 postawiła edycję
  `customFields`). Przy zapisie pola o nazwie zajętej przez tag Navidrome (`getTagIndex()`) —
  **ostrzeżenie, nie blokada**: „Navidrome ma już tag o tej nazwie; pole nakładki go przesłoni".
- Edytor `customFields` z Fazy 1 zaczyna podpowiadać nazwy z rejestru (Faza 1 zapisała wprost:
  „Bez podpowiedzi/listy znanych nazw pól (to element typowanego rejestru z Fazy 2)").

### 7. Edytor kategorii — `src/pages/library/categories/`

- **`components/CategoryMatchEditor.vue` (nowy)** — edytor predykatu bez pisania JSON-a:
  - przełącznik `all` / `any` (ToggleGroup, jak `categoryLimit` w `LocalGameSettingsForm.vue`),
  - lista wierszy warunków, każdy: **pole** (combobox z podpowiedziami = nazwy tagów z `getTagIndex()`
    ∪ nazwy z rejestru pól), **operator** (Select; lista **filtrowana po typie pola z rejestru** —
    dla pola `number` sensowne są `gt`/`lt`/`inTheRange`, dla `text` `is`/`isNot`/`contains`;
    `isMissing`/`isPresent` zawsze; pole spoza rejestru → pełna lista), **wartość** (Input; dla
    `inTheRange` dwa inputy, dla `isMissing`/`isPresent` żadnego; dla `is`/`isNot` podpowiedzi
    wartości z `getTagIndex()` dla wybranego pola),
  - „Dodaj warunek" / usuń wiersz.
  - Wzorzec podpowiedzi: `TagMultiSelect.vue` (query + lista sugestii + blur z opóźnieniem) —
    do przeniesienia, nie wymyślania od nowa.
- **`components/CategoryEditDialog.vue`** — `tagFilter` + `TagMultiSelect` + licznik dopasowań
  (`LibraryService.countTracksMatchingTagFilter`) zastąpione przez `CategoryMatchEditor`.
  Walidacja przez `categorySchema.omit({ id: true, createdAt: true })` zostaje jak jest.
- **`components/TagMultiSelect.vue`** — po zabraniu ostatniego użycia: usunąć.
- **`components/CategoryCard.vue`** — zamiast listy tagów renderuje predykat w czytelnej formie
  (`grouping is op` / `popularity > 2`, złączone „i"/„lub"). Mały helper `formatMatch(match): string[]`
  obok ewaluatora w `src/lib/categoryPredicate.ts`.

### 8. Wymiana kategorii i zestawów: JSON zamiast CSV — `src/lib/categoryJson.ts` (nowy)

Jeden moduł, **dwa niezależne formaty plików** (osobne przyciski i osobne ekrany, jak dziś).

#### 8.1 Kategorie

```ts
export function serializeCategoriesJSON(categories: Category[]): string
export function parseCategoriesJSON(text: string): { rows: ParsedCategory[], errors: { index: number, message: string }[] }
```

- Format pliku = tablica obiektów **dokładnie jak w §4.1 planu głównego**: `displayName`, opcjonalne
  `description`/`points`, `match`. Bez `id` i `createdAt` (nadawane przy imporcie).
- Serializacja: sortowanie po `displayName` (jak dziś w `serializeCategoriesCSV`), `JSON.stringify(_, null, 2)`.
- **Import jest upsertem po `displayName`** (decyzja użytkownika podjęta w trakcie realizacji,
  zastępuje pierwotny zapis „kolizja = błąd wiersza"): kategoria już obecna w bazie zostaje
  **nadpisana** zawartością z pliku, zachowując `id` i `createdAt` — dzięki czemu członkostwa
  w zestawach nie pękają. Pola pominięte w pliku są czyszczone; plik jest źródłem prawdy, więc
  import starszego pliku cofa zmiany zrobione w UI. Komunikat po imporcie rozróżnia dodane od
  nadpisanych. **Duplikat `displayName` wewnątrz jednego pliku** pozostaje błędem parsera.

#### 8.2 Zestawy kategorii

```ts
export function serializeCategorySetsJSON(sets: Array<{ set: CategorySet, members: Array<{ category: Category, order: number }> }>): string
export function parseCategorySetsJSON(text: string): { rows: ParsedCategorySet[], errors: { index: number, message: string }[] }
```

Format — tablica zestawów, kolejność członków = kolejność w tablicy:

```json
[
  {
    "name": "Konkurs 2026",
    "categories": ["Popularne Anime OP", "OSTy z gier", "Cokolwiek z Madoki"]
  }
]
```

- **Kolumna `order` znika jako byt** — była artefaktem płaskiego CSV. Przy serializacji: sortowanie
  członków po `order` i zapis samych nazw; przy imporcie: `order` = indeks w tablicy.
- Kategorie nadal adresowane po **`displayName`** (jak w CSV) — plik zestawów jest przenośny między
  instalacjami tylko razem z plikiem kategorii. Nazwa nieznana w bazie → błąd wiersza z podaniem
  nazwy, reszta zestawu importuje się; to zachowanie dzisiejszego importu CSV zestawów, do sprawdzenia
  w `CategorySetCsvImportButton.vue` i odtworzenia 1:1.
- **Ten sam kształt dla eksportu jednego zestawu i wszystkich** — jednoelementowa tablica vs
  wieloelementowa. Zastępuje dzisiejszą parę `serializeCategorySetCSV` / `serializeAllCategorySetsCSV`
  jedną funkcją i jednym parserem.

#### 8.3 Wspólne

- Parsowanie obu formatów: `z.array(...)` na schematach z `@/db/schemas`; **niepoprawny element nie
  wywala importu** — ląduje w `errors` z indeksem, reszta przechodzi (semantyka `parseCategoriesCSV`).
  Tekst, który nie jest w ogóle JSON-em, to wyjątek z czytelnym komunikatem (odpowiednik dzisiejszego
  `throw new Error('CSV parse error: …')`).
- Komponenty → warianty JSON (`.json`, `application/json`), teksty w UI „Export CSV" → „Export JSON":
  - `CategoryCsvExportButton.vue` / `CategoryCsvImportButton.vue` → `CategoryJsonExportButton.vue` / `CategoryJsonImportButton.vue`
  - `CategorySetCsvExportButton.vue` / `CategorySetCsvImportButton.vue` → `CategorySetJsonExportButton.vue` / `CategorySetJsonImportButton.vue`
- `src/lib/csv.ts`: **usunąć** `csvCategoryRowSchema`, `CsvCategoryRow`, `serializeCategoriesCSV`,
  `parseCategoriesCSV`, `csvSetRowSchema`, `CsvSetRow`, `parseCategorySetCSV`,
  `serializeCategorySetCSV`, `serializeAllCategorySetsCSV` + ich testy w `src/lib/__tests__/csv.spec.ts`.
  Zostaje w `csv.ts` wyłącznie to, co obsługuje **nakładkę utworów i stary import** (`parseCSV`,
  `parseOverlayCSV`, `serializeOverlayCSV`, `serializeTrackIdentityCSV`, `parsePlaybackRange`,
  `formatPlaybackRange`) — to płaskie tabele, które zostają w CSV.
- Nowe testy `src/lib/__tests__/categoryJson.spec.ts`: round-trip serialize→parse→serialize kategorii
  dla `all` i `any` oraz dla każdego operatora; round-trip zestawów z zachowaniem kolejności;
  plik z jednym elementem błędnym (reszta importuje się); zestaw wskazujący na nieistniejącą kategorię.

### 9. Silnik puli kategorii — `src/pages/local/engine/categoryPool.ts`

- `createCategoryPool(tracks, categories)` przyjmuje **`Array<{ id: string, fields: FieldBag }>`**
  zamiast `Track[]`, i **wyłącznie kategorie predykatowe** — dopasowanie przez `matchesCategory`
  zamiast `new Set(category.tagFilter)`.
- **`PlaylistBasedCategory` wypada z budowania puli.** Gałąź `isPlaylistBased` czytała `t.playlistIds`,
  którego na `{ id, fields }` nie ma. `EngineCategory` upraszcza się do typu kategorii predykatowej.
  `playlistBasedCategorySchema` **zostaje w schematach** i `ephemeralCategoryMap` w store zostaje
  **tylko do odczytu** — po to, by zapisane/rozpoczęte gry z Fazy 1 nadal wyświetlały swoje nazwy
  kategorii. Przełącznik `generatePlaylistCategories` w `LocalGameSettingsForm.vue` **zostaje jak jest,
  poza zakresem** (nie działał dla źródeł Navidrome już w Fazie 1).
- `pickFromCategory`, `getCategoryCounts`, `isCategoryPoolExhausted` — bez zmian.
- `src/pages/local/engine/__tests__/categoryPool.spec.ts` — przepisać wejście na worki pól.

### 10. Setup gry i raport pokrycia — `src/pages/local/setup/`

- **`LocalSetupView.vue`**:
  - `totalTracks` (dziś `number`) rozszerza się o **przechowanie zmaterializowanej puli** w refie —
    debounce 500 ms i `poolPreviewRequest` (ochrona przed wyścigiem) zostają bez zmian.
  - `gameMode` przestaje być na sztywno `'random'`; komentarz „only starts working again once Phase 2…"
    znika.
  - Nowy stan: wybrany **zestaw kategorii** (`categorySetId | null`).
  - `computed` raportu: `buildCoverageReport(pool, kategorieZZestawu, settings.maxRounds)`.
    Liczy się lokalnie z już pobranej puli — **żadnego dodatkowego ruchu sieciowego**.
  - Przekazanie wybranych kategorii do `createNavidromeGame`.
- **`components/CategorySetPicker.vue` (nowy, slice-local)** — wybór zestawu kategorii, renderowany
  w kolumnie ustawień w istniejącej gałęzi `gameMode === 'category'` (`LocalGameSettingsForm.vue:167`,
  obok `categoryLimit`). Lista zestawów z `useCategorySetsStore`.
- **`components/CoverageReport.vue` (nowy, slice-local)** — pod pickerem, w tej samej gałęzi:
  - wiersz na kategorię: nazwa, punkty, **liczba utworów** (to jest „widzę 47 utworów kwalifikuje się"),
    wyróżnienie gdy `tooFewForRounds`,
  - podsumowanie: `matchedByNone` („N utworów nie trafia do żadnej kategorii"),
    `matchedByMultiple` („N utworów trafia do kilku"),
  - komunikat, gdy `tagsUnavailable` — „nie udało się pobrać tagów z Navidrome, kategorie będą puste".
- Przycisk „Play!" w trybie kategorii wymaga wybranego zestawu z co najmniej jedną niepustą kategorią
  (rozszerzenie `startButtonText` / `:disabled`, wzorzec już w pliku).

### 11. Store gry — `src/pages/local/stores/localGame.ts`

- **`createNavidromeGame(teams, settings, sources, categories: Category[])`** — nowy parametr.
  Gdy `settings.gameMode === 'category'`: buduje `categoryPoolState` przez `createCategoryPool`
  z worków pól zamrożonej puli i ustawia `trackPoolState` na pustą pulę (symetrycznie do dzisiejszego
  `createGame`, linia ~217: `createPool(isCategory ? [] : …)`).
  Pula materializowana jest **ponownie** w store (nie przekazywana z widoku): podgląd w setupie jest
  debounce'owany i może być w locie w momencie kliknięcia „Play!", więc przekazanie go groziłoby
  zamrożeniem nieaktualnej puli. Koszt: dwa żądania na źródło przy starcie.
- **`_loadTrack`** — bez zmian; `toDisplayTrack` dalej produkuje `Track` do UI rundy.
- **`currentTrackMatchingCategories`** — dziś rzutuje na `Category` i czyta `tagFilter`; przechodzi
  na `matchesCategory` z worka pól bieżącego utworu (`game.navidromeTracks[id].fields`).
- **`createGame` — usunięte** (decyzja użytkownika) wraz z eksportem z store'a.

### 12. Sprzątanie martwego kodu

- `src/services/library.ts` — `countTracksMatchingTagFilter` usunięte (jedyny konsument to
  `CategoryEditDialog`), plus ewentualny test w `src/services/__tests__/library.spec.ts`.
- `src/pages/local/stores/localGame.ts` — `createGame` (patrz §11).
- `src/lib/csv.ts` — funkcje CSV kategorii **i zestawów kategorii** (patrz §8.3).
- `src/pages/library/categories/components/TagMultiSelect.vue` (patrz §7).
- **Bez usuwania**: `src/pages/library/` (stara biblioteka `Track`-owa), `trackSchema`, `db.tracks`,
  `playlistBasedCategorySchema`. To zakres Fazy 5 („wygaszenie `harmonify-music-server`") i wyjęcie
  ich tutaj rozlałoby fazę.

### 13. Dokumentacja

- `CHANGELOG.md` sub-repa frontendu — wpis o zmianie modelu kategorii, **braku migracji starych
  kategorii** (kasowane przy upgradzie bazy) i zmianie formatu wymiany kategorii **oraz zestawów
  kategorii** z CSV na JSON (stare pliki CSV tych dwóch encji przestają się importować).
- `.claude/docs/` — jeśli istnieje opis modelu kategorii, zaktualizować; nowego dokumentu nie tworzyć.

---

## Czego Faza 2 nie robi (zakres zamknięty)

- **Brak zagnieżdżonych predykatów** — jeden poziom `all`/`any`. `(A and B) or C` jest niewyrażalne.
- **Brak `valuesLimitations` / deduplikacji** — Faza 3. Liczby w raporcie są dziś przed dedupem.
- **Brak minimalnej odległości** — Faza 4.
- **Brak push-downu predykatu do `/api/song`** (§4.1, korzyść 2) — pokrycie liczone lokalnie na
  zmaterializowanej puli. Materializacja i tak zachodzi, więc push-down nic dziś nie oszczędza.
- **Brak licznika dopasowań w edytorze kategorii** — uzasadnienie w tabeli decyzji.
- **Brak generowanych kategorii per playlista** dla źródeł Navidrome (`generatePlaylistCategories`) —
  wymagałoby zapamiętania źródła pochodzenia na zamrożonym utworze; nie jest w „Zakresie" briefu.
  Przełącznik „Playlist categories" zostaje widoczny i bez efektu. → **przeniesione do
  [Fazy 5](./Harmonify%20v5%20—%20Faza%205.md)** (decyzja: implementować, nie wyrzucać).
- **`CheatInput` ukryty, nie naprawiony** dla gier Navidrome — wykryte przy realizacji, nie było
  w planie. Szuka po `sourceId` w `db.tracks` (stara biblioteka), więc dla zamrożonej puli nie
  działa. → **przeniesione do [Fazy 5](./Harmonify%20v5%20—%20Faza%205.md)**, razem z resztą
  wymiatania odwołań do `db.tracks` ze slice'u `/local`.
- **Brak migracji starych kategorii** — świadomie, zgodnie z „czysty start; konwersja ręczna".
- **Rejestr pól bez aliasów i reguł walidacji** — tylko nazwa, typ, ostrzeżenie o kolizji.

---

## Weryfikacja

**Automatyczna** (z `harmonify-frontend/`):

```bash
pnpm lint:fix && pnpm type-check && pnpm vitest run
```

Nowe/zmienione zestawy testów: `categoryPredicate.spec.ts`, `categoryCoverage.spec.ts`,
`categoryJson.spec.ts`, `categoryPool.spec.ts`, `navidromeGameSource.spec.ts`, `csv.spec.ts`.

**Ręczna — przejście kryterium odbioru** (Navidrome pod `http://localhost:4533`):

1. `/library/categories` → „Add category" → nazwa **„Popularne Anime OP"**, tryb **`all`**,
   warunek 1: pole `grouping` (podpowiedziane z `/api/tag`), operator `is`, wartość `op`;
   warunek 2: pole `popularity` (z rejestru pól, typ `number`), operator `gt`, wartość `2`. Punkty 10.
2. Zapis → karta kategorii pokazuje `grouping is op` i `popularity > 2`.
3. Export JSON → plik zawiera dokładnie kształt z §4.1. Import tego samego pliku → bez duplikatów,
   komunikat mówi „1 overwritten", nie „1 created". Zmiana `points` w pliku i ponowny import →
   zmiana widoczna na karcie kategorii (upsert, nie insert-only). Usunięcie `points` z pliku
   i import → punkty znikają (plik jest źródłem prawdy).
4. `/library/category-sets` → zestaw z tą kategorią. Export JSON → tablica z jednym obiektem
   `{ name, categories: [...] }`, kolejność zgodna z UI. Import po zmianie kolejności w pliku →
   kolejność w UI podąża za tablicą. Import zestawu wskazującego na nieistniejącą nazwę kategorii →
   błąd tego elementu, reszta wchodzi.
5. `/local/setup` → tryb **Categories** → wybór playlisty → wybór zestawu → **raport pokrycia
   pokazuje liczbę utworów w kategorii** oraz liczby „w żadnej"/„w kilku".
6. Ustawienie liczby rund powyżej liczby utworów w kategorii → ostrzeżenie `tooFewForRounds`.
7. „Play!" → wybór kategorii w rundzie → utwór leci, punktacja zgodna z `points` kategorii.
8. Restart przeglądarki w trakcie gry → wznowienie działa (pula i worki pól są zamrożone w grze).
9. Kontrola wielkości liter: utwór z `grouping: ["ED"]` wpada do kategorii zdefiniowanej jako
   `grouping is ed`.
10. Kontrola pułapki playlist: kategoria licząca N utworów dla **playlisty** daje tę samą liczbę,
    gdy ten sam zbiór wybierzemy jako **album** (join po `mediaFileId` vs `id`).
11. Wyłączenie Navidrome w trakcie setupu → komunikat o niedostępnych tagach zamiast pustego raportu.
