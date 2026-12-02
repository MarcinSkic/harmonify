# Harmonify v5 — Faza 1 — Gra losowa na Navidrome + nakładka lokalna

> Część [planu implementacji](./Harmonify%20v5%20—%20plan%20implementacji.md). Kontekst decyzji
> (D0–D5), fakty o Navidrome i model domenowy — w dokumencie głównym. Zależy od
> [Fazy 0](./Harmonify%20v5%20—%20Faza%200.md) (już zmergowana, `main`).

**Wartość:** „Wybieram dowolny album lub playlistę z Navidrome i gram pełną partię w trybie losowym."
To moment, w którym `harmonify-music-server` przestaje być potrzebny do czegokolwiek.

## Zakres

- Wybór źródła gry: dowolny album lub playlista Navidrome, wiele naraz.
- Materializacja puli przy starcie gry, zamrożona w encji gry (D3, §3 planu głównego).
- Nakładka lokalna: `playbackRange`, `previewImageUrl`, wyłączenie utworu, `popularity` —
  kluczowana po `musicBrainzId` z fallbackiem `albumId|disc|track|title` (CSV dopasowuje tym samym
  kluczem dopiero od [Fazy 4.5](./Harmonify%20v5%20—%20Faza%204.5.md); w Fazie 1 import wymaga MBID).
  Harmonify pracuje w trybie tylko-do-odczytu wobec Navidrome i plików.
- Edycja nakładki z poziomu biblioteki (jak dziś widok utworów).
- **Import/eksport CSV adnotacji tym samym kluczem** — zastępuje dzisiejszy `sourceId`.
- **Test przenośności jako kryterium**: przełączenie adresu Navidrome na drugą instancję z tą samą
  kolekcją musi zachować wszystkie adnotacje.
- Wykrywanie osieroconych adnotacji + ekran naprawczy.
- **Czysty start bazy lokalnej, bez migratora.** Jedyny wymóg: przed pierwszym uruchomieniem nowej
  wersji wyeksportować historię wyników przyciskiem „Export all" (istnieje) i mieć aktualne CSV
  kategorii/zestawów — pozycja na checkliście wydania, nie funkcja do napisania. Powód: źródłem
  prawdy dla kategorii, zestawów i metadanych są pliki CSV utrzymywane poza aplikacją; to, co jest
  w IndexedDB, to kopia robocza.

**Kryterium odbioru:** rozegranie pełnej gry w trybie losowym na bibliotece z Navidrome, z zachowaniem
wszystkich dzisiejszych ustawień rozgrywki. Historia gier sprzed migracji nadal się otwiera.

> **Uwaga (ustalona w dyskusji nad planem):** ekran wykrywania/naprawy osieroconych adnotacji
> wymieniony w Zakresie powyżej jest **odłożony jako nice-to-have i poza zakresem Fazy 1** — patrz
> tabela decyzji niżej i `Harmonify v5 — plan implementacji.md` §7. Sam klucz (MBID + fallback) daje
> przenośność bez tego ekranu.

---

## Decyzje podjęte przed planem

| # | Decyzja |
|---|---|
| Gałąź | nowa gałąź `feat/v5-faza-1-navidrome-random-game` z `main` |
| Wybór źródła w `/local/setup` | **Zastępuje** dzisiejszy picker (CSV/Spotify/server) — `/local/setup` od teraz oferuje wyłącznie album/playlistę Navidrome. Stare tabele `playlists`/`tracks` zostają nietknięte w Dexie — nadal służą `/game` (multiplayer, zamrożony wg D2) i `/library`. Tryb kategorii jest wyłączony dla nowego pickera do czasu Fazy 2 (kategorie na tagach Navidrome) — Faza 1 to wyłącznie `gameMode: 'random'`. |
| Ekran naprawczy osieroconych adnotacji | **Odłożony jako nice-to-have, poza zakresem Fazy 1.** Klucz (MBID + fallback) sam w sobie daje przenośność — wykrywanie/naprawa to osobna, nieblokująca funkcja. Wymaga aktualizacji `Harmonify v5 — plan implementacji.md` §7 (odłożone) i wykreślenia z Zakresu/Kryterium odbioru powyżej. |
| Historia sprzed migracji | Dotyczy `GameResult`/`/results` (już w pełni zdenormalizowane, nie czyta `db.tracks` ani `db.localGames`) — działa bez zmian. Niedokończone (`status: 'playing'`) gry sprzed migracji mogą przestać być wznawialne — zaakceptowane, spójne z „czysty start, bez migratora" (użytkownik kończy/eksportuje przed aktualizacją). |
| `popularity` jako pole nakładki | **Nie jest polem specjalnym w schemacie.** To zwykły wpis w generycznym `customFields` (klucz → wartość tekstowa, bez typowania i bez logiki) — dokładnie tak samo jak każde inne przyszłe pole użytkownika. W przeciwieństwie do `playbackRange`/`previewImageUrl`/`enabled`, które mają realnego konsumenta w Fazie 1 (odtwarzacz, wyświetlanie, filtrowanie puli przy materializacji), `popularity` w Fazie 1 nie jest przez nic czytane — to celowe uproszczenie zamiast budowania od razu pełnego typowanego rejestru pól z §4.1.1 planu głównego (operatory `gt`/`lt`/`contains` per typ pola), który i tak ma sens dopiero z Fazą 2, gdy predykaty kategorii zaczną czytać te pola. |
| Fallback klucza (`albumId|disc|track|title`) w imporcie CSV | **Faza 1 dowozi import dopasowywany wyłącznie po `musicBrainzId`**; wiersz bez niego trafia do listy `unmapped` (ostrzeżenie w toaście z tytułem do identyfikacji) i nie jest aplikowany. Powód: dane w CSV to tekst wpisany/wyeksportowany kiedyś, poza kontrolą appki — ciche dopasowanie po tytule ryzykuje przypisanie nakładki do złego utworu bez żadnego sygnału. Fallback **zostaje** w `deriveOverlayKey`/edycji na żywo z poziomu UI (§1, §4) — tam klucz liczy się z pól aktualnego, realnego utworu z Navidrome. **Konsekwencja:** eksport→reimport własnego CSV nie jest pełnym round-tripem dla utworów bez MBID. W Fazie 1 przyjęliśmy, że dotyczy to <1% biblioteki; pomiar (§1.1 planu głównego) pokazał 2,9% biblioteki i **21% playlisty konkursowej**, więc [Faza 4.5](./Harmonify%20v5%20—%20Faza%204.5.md) rozszerza dopasowanie o klucz złożony liczony z kolumn `albumId,discNumber,track`, które eksport i tak zapisuje — sprzeciw wobec dopasowania po samym tytule zostaje w mocy, bo `albumId` to PID, którego nikt nie wpisuje z ręki. |

---

## Kolejność realizacji (agenci)

Ze względu na zależności między plikami, realizacja idzie w trzech blokach, sekwencyjnie:

1. **Warstwa danych/serwisów** (§1, §2, §3) — bez Vue, fundament dla reszty.
2. **Store gry lokalnej i router** (§6, §7) — potrzebuje tylko §1–§3, nie potrzebuje UI z §4/§5.
3. **UI Navidrome** (§4, §5, §8) — potrzebuje §1–§3 (typy/serwisy) i §6 (akcja `createNavidromeGame`,
   którą `LocalSetupView.vue` wywołuje na submit).

## Plan techniczny (per-plik)

### 1. Nakładka lokalna — klucz, schemat, serwis

**`src/lib/trackOverlayKey.ts`** (nowy, czysta funkcja + testy — zgodnie z wymogiem architektonicznym
§5.1/§0 planu głównego):

```ts
export interface OverlayKeySource {
  musicBrainzId?: string
  albumId?: string
  discNumber?: number
  track?: number
  title: string
}
export function deriveOverlayKey(source: OverlayKeySource): string {
  if (source.musicBrainzId)
    return source.musicBrainzId
  return `${source.albumId ?? ''}|${source.discNumber ?? ''}|${source.track ?? ''}|${source.title}`
}
```

Wzorowane na istniejącym podwójnym kluczowaniu w `applyCSVToPlaylist` (`src/services/library.ts:119-152`,
`bySourceId` + `byLocalId` fallback) — tu fallback jest częścią tego samego klucza, nie osobną mapą.
Testy: `src/lib/__tests__/trackOverlayKey.spec.ts` — MBID obecny → używany wprost; brak MBID → złożony
klucz; brakujące `albumId`/`discNumber`/`track` → puste segmenty, deterministyczny wynik.

**`src/db/schemas.ts`** — nowy typ + rozszerzenie istniejących:

```ts
export const trackOverlaySchema = z.object({
  id: z.string(), // wynik deriveOverlayKey — klucz podstawowy tabeli
  musicBrainzId: z.string().optional(),
  albumId: z.string().optional(),
  discNumber: z.number().optional(),
  track: z.number().optional(),
  title: z.string(),
  artist: z.string().optional(),
  playbackRange: playbackRangeSchema.nullable(),
  previewImageUrl: z.string().optional(),
  enabled: z.boolean().default(true),
  customFields: z.record(z.string(), z.string()).default({}),
  updatedAt: z.number(),
})
export type TrackOverlay = z.infer<typeof trackOverlaySchema>
```

Pola `musicBrainzId`/`albumId`/`discNumber`/`track`/`title`/`artist` to zapamiętany w momencie edycji
„odcisk" utworu — potrzebny wyłącznie do czytelnego eksportu CSV (kolumny), nie do dopasowania
(dopasowanie zawsze przez `id`). Rozszerz `metadataSourceSchema` o `'navidrome'` (potrzebne w §6 do
zbudowania syntetycznego `Track` dla odtwarzacza).

`customFields` — dowolne pary klucz→wartość wpisywane ręcznie przez użytkownika (w UI: „dodaj pole",
para tekst+tekst) lub przez nierozpoznaną kolumnę CSV (§2). Bez typowania, bez walidacji, **bez
żadnej logiki w Fazie 1** — appka nigdy nie czyta konkretnego klucza z `customFields` do niczego
(nie steruje odtwarzaniem, nie filtruje puli). `popularity` to zwykły, nieuprzywilejowany przykład
takiego pola, nie osobna kolumna schematu — patrz decyzja wyżej. Typowanie i wykorzystanie w
predykatach kategorii to Faza 2 (§4.1.1 planu głównego).

**`src/db/index.ts`** — nowa wersja Dexie:

```ts
db.version(6).stores({
  trackOverlays: 'id',
})
```

Nowa, pusta tabela — bez `.upgrade()`, zgodnie z „czysty start, bez migratora". Dodaj `trackOverlays`
do typu `Dexie & {...}` i do union eksportowanego z `db/index.ts`.

**`src/services/libraryOverlay.ts`** (nowy serwis, wzorzec namespace jak `LibraryService`):

- `getOverlay(key: string): Promise<TrackOverlay | undefined>`
- `getOverlaysByKeys(keys: string[]): Promise<Map<string, TrackOverlay>>` — `db.trackOverlays.bulkGet`
- `upsertOverlay(source: OverlayKeySource & { artist?: string }, patch: Partial<Pick<TrackOverlay, 'playbackRange' | 'previewImageUrl' | 'enabled'>>): Promise<void>` —
  liczy `id` przez `deriveOverlayKey`, scala z istniejącym wierszem (merge, nie replace), zapisuje
  `updatedAt: Date.now()`
- `setCustomField(source: OverlayKeySource & { artist?: string }, fieldName: string, value: string): Promise<void>` —
  merguje jeden klucz do `customFields` istniejącego wiersza (tworzy wiersz, jeśli brak)
- `removeCustomField(key: string, fieldName: string): Promise<void>` — usuwa jeden klucz z `customFields`
- `getAllOverlays(): Promise<TrackOverlay[]>` — do eksportu CSV

Dodaj barrel `export * as LibraryOverlayService from './libraryOverlay'` w `src/services/index.ts`.

### 2. CSV adnotacji (`src/lib/csv.ts`)

Nowe funkcje obok istniejących `parseCSV`/serializerów kategorii. **Odstępstwo od istniejącego wzorca**
(`transformHeader: h => h.trim().toLowerCase()`, używanego wszędzie indziej w tym pliku): tu nagłówki
NIE są globalnie lower-case'owane, bo dowolna kolumna spoza zbioru znanych staje się nazwą pola
w `customFields` i musi zachować oryginalną pisownię, jaką nadał użytkownik (żeby `Popularity` nie
wróciło z eksportu jako `popularity`). Zamiast tego: znane kolumny dopasowywane są do nagłówka
case-insensitive (`h.trim().toLowerCase() === 'musicbrainzid'` itd.), a każdy pozostały, niepusty
nagłówek (po `trim()`) trafia 1:1 jako klucz `customFields`.

- `parseOverlayCSV(text: string): { rows: Array<{ musicBrainzId: string, artist?: string, playbackRange: PlaybackRange | null, previewImageUrl?: string, enabled?: boolean, customFields: Record<string, string> }>, unmapped: Array<{ rowIndex: number, title?: string }> }` —
  wzorzec `{ rows, errors }` jak istniejące `parseCategoriesCSV`/`parseCategorySetCSV`. Znane kolumny:
  `musicBrainzId, title, artist, playbackRange, previewImageUrl, enabled` (dopasowanie
  case-insensitive). **`musicBrainzId` jest jedynym kluczem dopasowania** — wiersz bez niego (puste
  lub brak kolumny) trafia do `unmapped` (z `title`, jeśli podany, wyłącznie do identyfikacji przez
  użytkownika) i nie ląduje w `rows`. `title`/`artist` są w pełni opcjonalne, nie biorą udziału
  w dopasowaniu — `albumId`/`discNumber`/`track` **nie są kolumnami wejściowymi importu** (fallback
  z §1 dotyczy tylko edycji na żywo, patrz decyzja wyżej). `playbackRange` przez istniejący
  `parsePlaybackRange` (już eksportowany, `src/lib/csv.ts:5-14`). `enabled` przez `z.stringbool()`
  jak dziś. Każda inna kolumna (np. `popularity`, albo cokolwiek użytkownik sobie wymyśli) → wpis
  w `customFields` pod swoją oryginalną nazwą nagłówka; pusta wartość komórki pomijana (nie tworzy
  klucza).
- `serializeOverlayCSV(rows: TrackOverlay[]): string` — `Papa.unparse` ze stałymi kolumnami
  (`musicBrainzId, albumId, discNumber, track, title, artist, playbackRange, previewImageUrl,
  enabled`) w tej kolejności, plus **kolumny dynamiczne** = suma zbiorów kluczy `customFields` ze
  wszystkich wierszy (posortowane alfabetycznie dla stabilnego porządku), doklejone na końcu; wiersz
  bez danego klucza dostaje pustą komórkę. Pierwsza funkcja eksportu CSV dla nakładki utworów w tym
  pliku — dziś istnieje tylko dla kategorii/zestawów.
- `serializeTrackIdentityCSV(songs: SubsonicSong[]): string` — pomocniczy eksport (nie dotyczy
  nakładki) do mostu ze starego `sourceId` do nowego klucza: `Papa.unparse` z kolumnami `index`
  (pozycja 1-based w kolejności wejściowej listy), `musicBrainzId` (`song.musicBrainzId ?? ''`),
  `title` (`song.title`). Wyłącznie eksport, brak importu.

Testy: rozszerz istniejący plik testowy CSV (albo nowy `csv.spec.ts` jeśli go nie ma) o round-trip
parse→serialize→parse — w tym z jedną-dwiema dowolnymi kolumnami niestandardowymi (np. `popularity`,
`Priorytet`) sprawdzającymi zachowanie oryginalnej pisowni nazwy i wartości. Osobno: wiersz bez
`musicBrainzId` (pusty lub brak kolumny) → ląduje w `unmapped` z poprawnym `rowIndex`/`title`, nie
w `rows`, niezależnie od tego, czy ma wypełnione inne pola. Dodaj też krótki test
`serializeTrackIdentityCSV` (kolejność kolumn, `musicBrainzId` puste gdy brak, `index` 1-based zgodny
z kolejnością wejściowej listy).

### 3. Materializacja puli z Navidrome

**`src/services/navidromeGameSource.ts`** (nowy plik, poza `src/services/navidrome/` — korzysta
z publicznego API tego modułu, nie z wewnętrznych plików, zgodnie z niezmiennikiem Fazy 0):

```ts
export interface NavidromeGameSourceRef {
  type: 'album' | 'playlist'
  id: string
  name: string
  imageUrl?: string
}

export interface FrozenNavidromeTrack {
  id: string // song.id — ulotny uchwyt, ważny tylko w obrębie tej zamrożonej gry (patrz uwaga niżej)
  overlayKey: string
  title: string
  artist?: string
  albumName?: string
  albumId?: string
  coverArt?: string
  durationMs?: number
  playbackRange: PlaybackRange | null
  previewImageUrl?: string
}

export async function materializePool(
  sources: NavidromeGameSourceRef[],
): Promise<FrozenNavidromeTrack[]>
```

Implementacja: dla każdego źródła `NavidromeService.getAlbum(id)`/`getPlaylist(id)` → `songs`; scal
w `Map<songId, SubsonicSong>` (dedup po `song.id`, utwór może być w kilku wybranych źródłach); policz
`overlayKey = deriveOverlayKey({ musicBrainzId: song.musicBrainzId, albumId: song.albumId,
discNumber: song.discNumber, track: song.track, title: song.title })` dla każdego; jedno zbiorcze
`LibraryOverlayService.getOverlaysByKeys(keys)`; zbuduj `FrozenNavidromeTrack[]`, **pomijając** utwory
z `overlay.enabled === false`. `playbackRange`/`previewImageUrl` z nakładki (`undefined`/`null`, jeśli
nakładki brak).

**Uwaga do wpisania w plik (dla review):** `song.id` trafia tu do trwałego zapisu (zamrożona pula
w `LocalGame`), pozornie wbrew zasadzie „`song.id` nigdy nie trafia do trwałego zapisu" z planu
głównego (§1, punkt 2). To nie jest to samo zastrzeżenie — tamto dotyczy **klucza nakładki**
(musi przeżyć zmianę instancji, więc nie może być kluczowane po `song.id`). Zamrożona pula gry to
inny byt: migawka potrzebna wyłącznie do dogrania **tej konkretnej** partii wobec **tej konkretnej**
instancji (audio streamuje się przez `song.id`). Test przenośności dotyczy nakładki, nie
niedokończonych/zakończonych gier — spójne z decyzją wyżej o niewznawialności starych gier.

Testy: `src/services/__tests__/navidromeGameSource.spec.ts` — mockowany `NavidromeService`
(`vi.mock`), sprawdź: dedup utworu obecnego w dwóch źródłach, wykluczenie `enabled: false`,
zastosowanie `playbackRange`/`previewImageUrl` z nakładki, brak nakładki → wartości domyślne.

### 4. Edycja nakładki — widok biblioteki Navidrome

Rozszerzenie `src/pages/navidrome/` (nie nowy slice — to ten sam ekran, co przeglądanie z Fazy 0):

- **`NavidromeTrackTable.vue`** — dodaj przełącznik `enabled` inline w wierszu (ten sam wzorzec co
  `enabled`-switch w `src/pages/library/components/TrackRow.vue`), wywołujący
  `LibraryOverlayService.upsertOverlay(..., { enabled })` od razu (bez dialogu — szybka akcja).
  Dodaj przycisk „Edytuj" otwierający nowy dialog.
- **`NavidromeTrackOverlayDialog.vue`** (nowy, obok istniejącego `NavidromeTrackTags.vue`, ten sam
  wzorzec dialogu): sekcja stałych pól — `playbackRange` (dwa inputy `mm:ss`, walidacja przez
  `parsePlaybackRange`, ograniczenie do `song.duration`), `previewImageUrl` (input URL + `<img>`
  podgląd — zwykły tag, edytor nie potrzebuje proxy `linkPreview`, to tylko podgląd w UI), `enabled`
  (switch, zdublowany z tabelą dla wygody); osobna sekcja „Dodatkowe pola" — lista wierszy
  `customFields` (dwa inputy tekstowe: nazwa + wartość, przycisk usuń), przycisk „Dodaj pole" dopisujący
  pusty wiersz. Bez podpowiedzi/listy znanych nazw pól (to element typowanego rejestru z Fazy 2) —
  zwykłe wolne pole tekstowe na nazwę. Zapis: `playbackRange`/`previewImageUrl`/`enabled` przez
  `LibraryOverlayService.upsertOverlay`, zmiany w `customFields` przez `setCustomField`/
  `removeCustomField` (po jednym wywołaniu na zmieniony wiersz, albo na blur/zamknięcie dialogu —
  szczegół do ustalenia przy implementacji). `OverlayKeySource` budowany z `SubsonicSong`
  (`musicBrainzId, albumId, discNumber, track, title`) + `artist`. Odczyt bieżącego stanu przez
  `LibraryOverlayService.getOverlay(key)` przy otwarciu.
- CSV: dwa przyciski w `NavidromeLibraryView.vue` (obok istniejących zakładek) — „Importuj CSV" (input
  file → `parseOverlayCSV` → pętla `upsertOverlay` po `rows` (każdy ma gwarantowany `musicBrainzId`);
  toast podsumowujący: „Zaimportowano N, pominięto M bez musicBrainzId" — gdy `unmapped.length > 0`,
  toast typu warning z listą tytułów pominiętych wierszy (capowana do rozsądnej liczby, np. 10, z
  „i M więcej"), żeby użytkownik wiedział, które utwory wymagają uzupełnienia `musicbrainz_trackid`
  w tagach i ponownego skanu Navidrome) i „Eksportuj CSV" (`LibraryOverlayService.getAllOverlays()` →
  `serializeOverlayCSV` → pobranie pliku, ten sam wzorzec co `exportGameResult` w
  `localGame.ts:601-610`, Blob + `<a download>`).
- **Eksport identyfikatorów albumu/playlisty** — osobna, czysto pomocnicza funkcja (nie dotyka
  nakładki, nie zapisuje niczego), adresująca wprost problem mostu ze starego `sourceId` do nowego
  klucza (patrz dyskusja o migracji CSV). Przycisk „Eksportuj ID" w `NavidromeTrackTable.vue`,
  widoczny przy otwartym albumie/playliście. Eksportuje **bieżącą, już wczytaną** listę `songs:
  SubsonicSong[]` (bez dodatkowych zapytań do API) przez `serializeTrackIdentityCSV` (§2), Blob +
  `<a download>` jak wyżej. Wyłącznie eksport — brak odpowiadającego importu; to surowiec do ręcznego
  dopasowania starych wierszy (np. arkusza `sourceId`) do MBID-ów poza aplikacją, nie mechanizm
  migracji sam w sobie.

### 5. Wybór źródła gry (`/local/setup`)

**`src/pages/navidrome/components/NavidromeCoverGrid.vue`** — rozszerz o opcjonalny tryb selekcji:
`selectable?: boolean`, `selectedIds?: string[]`, `update:selectedIds` — gdy `selectable`, klik na
kafelku przełącza zaznaczenie (checkbox nałożony na okładkę) zamiast emitować „otwórz". Współdzielony
przez przeglądanie (Faza 0, `selectable: false`) i nowy picker.

**`src/pages/local/setup/components/NavidromeGameSourcePicker.vue`** (nowy, zastępuje
`LibraryTrackPicker` w `LocalSetupView.vue`): zakładki Albumy/Playlisty (jak `NavidromeLibraryView`),
oba `NavidromeCoverGrid` w trybie `selectable`, jedna wspólna lista zaznaczeń
`NavidromeGameSourceRef[]` łącząca oba typy (persistuje `type` przy zaznaczeniu). Ładowanie przez
istniejący `useLoadNavidromeLibrary` (sprawdź aktualną sygnaturę przed użyciem — Faza 0 dodała go
w kształcie `useLoadServerLibrary`). Emit `update:selected` z pełnym `NavidromeGameSourceRef[]`
(z `name`/`imageUrl` do wyświetlenia i do `finishGame`).

**`LocalSetupView.vue`** — zamień `selectedPlaylistIds`/`LibraryTrackPicker` na `selected:
NavidromeGameSourceRef[]` + nowy picker. Ukryj/usuń przełącznik trybu gry (`gameMode`) — wymuś
`settings.gameMode = 'random'` (tryb kategorii wraca w Fazie 2). Reszta ustawień
(`LocalGameSettings` — punktacja, czas, `trackStartMode` itd.) bez zmian. Na submit: wywołaj
`localGameStore.createNavidromeGame(...)` (§6, już zaimplementowane w bloku 2).

### 6. `src/pages/local/stores/localGame.ts`

**`src/db/schemas.ts`** — rozszerz `localGameSchema`:

```ts
source: z.enum(['library', 'navidrome']).optional(), // brak = stara gra (przed migracją)
navidromeTracks: z.record(z.string(), frozenNavidromeTrackSchema).optional(), // klucz: song.id
navidromeSources: z.array(navidromeGameSourceRefSchema).optional(),
```

(`frozenNavidromeTrackSchema`/`navidromeGameSourceRefSchema` — odpowiedniki typów z §3, jako schematy
Zod obok reszty w `schemas.ts`.) Brak nowej wersji Dexie potrzebnej dla samej tabeli `localGames` —
to opcjonalne pola na istniejącym sklepie, nie nowy indeks.

Nowa akcja store'a, obok `createGame` (nie zamiast — `createGame` zostaje nietknięty dla starych
wywołań/typów, jeśli gdzieś jeszcze referowany; w praktyce po zmianie w `LocalSetupView.vue` jedyny
wywołujący to nowa ścieżka):

```ts
async function createNavidromeGame(
  teams: { name: string }[],
  settings: LocalGameSettings, // gameMode wymuszone 'random' przez wywołującego
  sources: NavidromeGameSourceRef[],
): Promise<string>
```

Ciało: `materializePool(sources)` → `Map<id, FrozenNavidromeTrack>`; `trackPoolState =
createPool(candidates.map(t => t.id))` (bez zmian w `trackPool.ts` — silnik operuje na dowolnych
stringach). Reszta identyczna jak `createGame` (teams, id, `_persist`), plus `source: 'navidrome'`,
`navidromeTracks`, `navidromeSources: sources`, `selectedPlaylistIds: []` (nieużywane dla tej ścieżki,
zostaw puste dla zgodności typu).

**`_loadTrack(trackId)`** — rozgałęź na `game.value?.source`:

```ts
async function _loadTrack(trackId: string) {
  const g = game.value
  if (g?.source === 'navidrome') {
    const t = g.navidromeTracks?.[trackId]
    currentTrack.value = t ? toDisplayTrack(t) : null
    return
  }
  currentTrack.value = await db.tracks.get(trackId) ?? null
}
```

Nowa funkcja pomocnicza (w tym samym pliku lub `src/pages/local/engine/`): `toDisplayTrack(t:
FrozenNavidromeTrack): Track` — buduje pełny, poprawny obiekt `Track` (wymagany przez istniejące UI
rundy/odtwarzacz, bez zmian w tamtych komponentach): `sourceId: t.id`, `name: t.title`, `artists:
t.artist ? [t.artist] : []`, `albumName: t.albumName ?? ''`, `albumImageUrl:
NavidromeService.getCoverArtUrl(t.coverArt)` (jeśli `coverArt`), `audioUrl:
NavidromeService.getStreamUrl(t.id)`, `durationMs: t.durationMs ?? 0`, `playbackRange:
t.playbackRange`, `previewImageUrl: t.previewImageUrl`, `tags: []`, `playlistIds: []`,
`metadataSource: 'navidrome'`, `enabledByPlaylist: {}`, `createdAt: Date.now()`. **Ten obiekt nigdy
nie trafia do `db.tracks`** — żyje tylko w `currentTrack` ref.

**`finishGame()`** — rozgałęź budowę `selectedPlaylists` w `GameResult`:

```ts
const selectedPlaylists = game.value.source === 'navidrome'
  ? (game.value.navidromeSources ?? []).map(s => ({ id: s.id, name: s.name, imageUrl: s.imageUrl }))
  : (await db.playlists.bulkGet(game.value.selectedPlaylistIds))
      .filter((p): p is NonNullable<typeof p> => p != null)
      .map(p => ({ id: p.id, name: p.name, imageUrl: p.imageUrl }))
```

Reszta `finishGame` bez zmian — `GameResult.selectedPlaylists` nie zmienia kształtu.

Poza zakresem tego pliku w Fazie 1 (tryb kategorii dla Navidrome to Faza 2, więc nietknięte):
`categoryPoolState`, `pickCategory`, `_findTracksInPool`, `checkSourceId`, `playSpecificTrack` —
gated już dziś przez `gameMode !== 'category'`, nowa ścieżka zawsze ma `gameMode: 'random'`.

### 7. Router (`src/router/index.ts`)

`/local/setup` dostaje `beforeEnter: beforeNavidromeEnter` (istniejący guard z Fazy 0, ten sam co
`/navidrome` — sprawdza `isConnected`, w razie braku: toast + otwarcie dialogu + redirect na `home`).
`/local/:id/round` i `/local/:id/result` bez zmian (istniejący `beforeLocalGameEnter` wystarcza —
sprawdza istnienie encji w Dexie, źródło audio wewnątrz rundy to już nie jego odpowiedzialność).

### 8. Dokumentacja

Dopisz sekcję do `docs/navidrome-setup.md` (Faza 0): format CSV adnotacji — kolumny, semantyka klucza
(MBID vs fallback, `musicBrainzId` jako jedyny klucz dopasowania przy imporcie, `customFields`
dynamiczne), przykładowy wiersz, plus krótka wzmianka o przycisku „Eksportuj ID" jako narzędziu
migracji ze starych, `sourceId`-kluczowanych arkuszy. Zaktualizuj `Harmonify v5 — plan implementacji.md`
§7 (Odłożone, ale nieblokujące): dodaj wiersz „Ekran naprawczy osieroconych adnotacji — nice-to-have,
poza zakresem Fazy 1" z odnośnikiem do tego pliku.

### 9. Testy

Vitest, `harmonify-frontend/`:

- `src/lib/__tests__/trackOverlayKey.spec.ts` (§1)
- CSV round-trip dla nakładki (§2)
- `src/services/__tests__/navidromeGameSource.spec.ts` (§3, `NavidromeService` mockowany)
- Jeśli w repo istnieje już precedens testów operujących na Dexie (np. `fake-indexeddb` jako
  devDependency) — dodaj też test `libraryOverlay.ts` (upsert/merge/bulkGet). Jeśli precedensu nie ma,
  pomiń — nie wprowadzaj nowej zależności testowej tylko dla tego serwisu, poleganie na testach
  wyższego poziomu (`navidromeGameSource.spec.ts` mockuje `LibraryOverlayService`, więc logika CRUD
  i tak zostaje zweryfikowana pośrednio przez `materializePool`).

### 10. Czego Faza 1 nie robi (zakres zamknięty)

- Nie implementuje kategorii na tagach Navidrome, raportu pokrycia ani filtrowania — Faza 2.
- Nie implementuje deduplikacji (`valuesLimitations`) — Faza 3.
- Nie implementuje minimalnej odległości — Faza 4.
- Nie implementuje ekranu wykrywania/naprawy osieroconych adnotacji — odłożone, nice-to-have (patrz
  decyzje wyżej).
- Nie implementuje typowanego rejestru pól nakładki (nazwa + typ, świadomość operatorów `gt`/`lt`
  vs. `contains`/`startsWith` z §4.1.1 planu głównego) — `customFields` to nietypowane pary
  string→string, bez walidacji i bez żadnego konsumenta w tej fazie. Typowanie i wykorzystanie
  w predykatach kategorii to Faza 2.
- Nie usuwa starych tabel `playlists`/`tracks`/starego `/library` — nadal służą `/game` (D2).
- Nie dotyka `/game`, Spotify, multiplayera.
- Nie zmienia `LocalGameSettings` ani UI rundy/wyniku poza tym, co wymusza rozgałęzienie źródła danych
  w `_loadTrack`/`finishGame`.

---

## Weryfikacja

Automatyczna, w `harmonify-frontend/`:

```bash
pnpm lint:fix
pnpm type-check
pnpm vitest run
```

Ręczna (wymaga działającego Navidrome — wykonuje właściciel projektu):

1. `/navidrome` → edytuję nakładkę utworu (playbackRange, previewImageUrl, enabled) i dodaję dowolne
   pole niestandardowe (np. `popularity`) → zapis widoczny po ponownym otwarciu edytora.
2. Eksportuję CSV adnotacji → poprawne kolumny i wartości.
3. Importuję ten sam CSV do pustej nakładki (po wyczyszczeniu IndexedDB) → wartości wracają identyczne
   dla utworów, które miały `musicBrainzId` w eksporcie; dla ewentualnych utworów bez MBID (jeśli takie
   są w bibliotece) toast jasno mówi, że zostały pominięte.
3a. Otwieram album/playlistę → „Eksportuj ID" → CSV ma poprawny `index`/`musicBrainzId`/`title` dla
    widocznych utworów, w tej samej kolejności co lista na ekranie.
3b. Importuję CSV z ręcznie usuniętym `musicBrainzId` w jednym wierszu → toast ostrzega o 1 pominiętym
    wierszu z tytułem, reszta importuje się normalnie.
4. `/local/setup` → wybieram dwa albumy i jedną playlistę Navidrome naraz → startuję grę.
5. Gra losowa: utwory grają z Navidrome (stream działa), respektują `playbackRange`/wyłączenie
   z nakładki, wynik zapisuje się i otwiera w `/results`.
6. Przełączam adres Navidrome na drugą instancję z tą samą kolekcją (ta sama biblioteka, inny URL) →
   nakładka (playbackRange/customFields/itd.) nadal obowiązuje dla tych samych utworów.

---

## Do poprawy (znalezione podczas testów ręcznych, nie zablokowały merge'a)

- ~~**Nazwa pliku „Eksportuj ID"** (`NavidromeTrackTable.vue`) nie zawiera tytułu albumu/playlisty~~
  **Naprawione.** `NavidromeTrackTable` dostaje `sourceName` (z `NavidromeLibraryView.vue`'s
  `selection.title`), plik eksportuje się jako `<nazwa-źródła>-ids.csv` (sanityzowana nazwa).
- ~~**Siatka albumów/playlist scrolluje całą stronę** zamiast mieć własny wewnętrzny scroll~~
  **Naprawione (trzy niezależne, nawarstwione przyczyny).** (1) `lg:items-start` na gridzie w
  `LocalSetupView.vue` nadpisywał domyślny `stretch` — usunięte. (2) `NavidromeGameSourcePicker.vue`
  (blok 3) nie trzymał się udokumentowanego wzorca dla `ScrollArea` z `.claude/docs/scroll_area.md`
  (`TabsContent class="min-h-0 flex-1"` bez `flex`, `ScrollArea class="h-full"` zamiast
  `min-h-0 flex-1`) — dopasowane do siostrzanego, poprawnego `NavidromeLibraryView.vue`. (3) CSS
  Grid ma dokładnie ten sam domyślny `min-height: auto` co flexbox — `1fr` w
  `grid-template-rows` i tak nie kurczy się poniżej min-content zawartości, więc kolumna z siatką
  albumów rosła do wysokości treści mimo poprawnego (1) i (2). Naprawione przez
  `grid-rows-[minmax(0,1fr)_50px]` + jawny `min-h-0` na każdym z trzech bezpośrednich dzieci grida.
  Udokumentowane jako nowy „Wzorzec 3" w `.claude/docs/scroll_area.md`, żeby nie odkrywać tego od
  nowa następnym razem. Infinite scroll świadomie nie wchodzi w zakres (patrz uwaga użytkownika) —
  to tylko poprawka istniejącego wewnętrznego scrolla.
- **Import CSV nie bierze `title` z wiersza dla dopasowanych utworów** (`NavidromeOverlayCsvImportButton.vue`,
  `importRow`) — `title` z CSV jest dziś parsowany wyłącznie do identyfikacji wierszy w `unmapped`
  (te bez `musicBrainzId`); dla dopasowanych wierszy appka zapisuje `title: existing?.title ??
  row.musicBrainzId`, ignorując `title` z pliku. Efekt: świeżo importowana nakładka (pierwszy raz
  widziany MBID) dostaje surowy UUID jako `title` zamiast czytelnej nazwy z CSV — kosmetyka, nie
  wpływa na dopasowanie/rozgrywkę. Poprawka: `parseOverlayCSV`/`OverlayCsvRow` powinny przenosić
  `title` też dla dopasowanych wierszy, a `importRow` powinien preferować `row.title` przed
  `existing?.title`.
