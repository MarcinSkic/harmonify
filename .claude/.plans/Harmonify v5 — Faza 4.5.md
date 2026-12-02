# Harmonify v5 — Faza 4.5 — Klucz nakładki dla utworów bez MBID (round-trip CSV)

> Część [planu implementacji](./Harmonify%20v5%20—%20plan%20implementacji.md). Kontekst decyzji
> (D0–D5), fakty o Navidrome (w tym §1.1 stan biblioteki i tabela warstw tożsamości w §1) —
> w dokumencie głównym. Zależy od [Fazy 1](./Harmonify%20v5%20—%20Faza%201.md); niezależna od
> Faz [2](./Harmonify%20v5%20—%20Faza%202.md), [3](./Harmonify%20v5%20—%20Faza%203.md)
> i [4](./Harmonify%20v5%20—%20Faza%204.md). Numer „4.5" to kolejność wykonania, nie zależność —
> można ją zrobić przed Fazą 4.

**Wartość:** „Eksportuję CSV nakładki, poprawiam w arkuszu, importuję z powrotem — i wracają też
utwory z gier, które nie mają MusicBrainz ID."

## Skąd ta faza

Faza 1 świadomie odcięła dopasowanie po kluczu złożonym na imporcie CSV, opierając decyzję na
liczbie „<1% biblioteki bez MBID" (§1.1 planu głównego). Ta liczba jest zła tam, gdzie boli:
**biblioteka jako całość nie jest tu istotna, istotna jest playlista konkursowa**. Pomiar niżej.

## Pomiar (2026-09-06, lokalna instancja Navidrome)

Źródło: natywne `/api/song?_end=0` (cała biblioteka) oraz `getPlaylist` dla playlisty konkursowej
`Quizes/Games`. Skrypty pomiarowe były jednorazowe, poza repo.

Oba pomiary mierzą to samo pole: subsonicowe `musicBrainzId` (to, które czyta `deriveOverlayKey`)
jest **równe natywnemu `mbzRecordingID`** — 123/123 zgodnych wartości po złączeniu po `id`, zero
rozjazdów obecności, zero trafień w `mbzReleaseTrackId`. Czyli klucz naprawdę stoi na MBID
*nagrania*, wspólnym dla wszystkich wydań, a nie na identyfikatorze konkretnego wydania.

| Miara | Cała biblioteka | Playlista `Quizes/Games` |
|---|---|---|
| Utworów | 4826 | 156 |
| Bez `musicbrainz_trackid` | 141 (**2,9%**) | 33 (**21,2%**) |
| Bez `albumId` | **0** | **0** |
| Bez `discNumber` | 124 | 25 |
| Bez `track` | 72 | 14 |
| Kolizje klucza `albumId\|disc\|track\|title` | 1 para (duplikat pliku, F4.5.9) | 0 |
| Kolizje tego klucza w podzbiorze bez MBID | **0** (141/141 unikalne) | **0** (33/33) |
| Kolizje w podzbiorze bez MBID **i** bez disc i track | **0** (71/71) | — |

**Wniosek, który przewraca założenie otwierające fazę:** obawa „gameripy nie mają też `albumId`"
nie potwierdza się — `albumId` jest obecny na **wszystkich** 4826 utworach, a nazwy albumów są
realne (żadnego `[Unknown Album]`). Klucz złożony nie degeneruje się do „tytułu w jednym worku";
degeneruje się co najwyżej do `albumId` z pustymi segmentami disc/track plus tytuł — i to nadal
jest unikalne na całym zmierzonym zbiorze. Dlatego **nie ma potrzeby sięgać po `song.id`** i płacić
za to utratą przenośności, którą otwarcie fazy z góry akceptowało.

## Zakres

- Import CSV dopasowuje wiersz **pełnym kluczem nakładki** (MBID, a w jego braku klucz złożony),
  a nie wyłącznie MBID-em. Format pliku się nie zmienia — eksport już dziś pisze kolumny
  `albumId,discNumber,track`.
- `unmapped` zwęża się do wierszy, z których nie da się policzyć żadnego klucza; nie znika.
- `OverlayCsvRow` przestaje nieść „MBID jako klucz" i zaczyna nieść klucz + tożsamość.
- Import przestaje zgadywać tożsamość nakładki (dziś nowa nakładka dostaje surowy identyfikator
  jako `title` — dług zapisany w Fazie 1).
- Przeniesienie nakładki na klucz MBID, gdy utwór zyskał `musicbrainz_trackid` po otagowaniu
  (dzisiejsza recepta z Fazy 1 osieroca nakładkę, którą miała ratować — F4.5.8).
- Eksport tożsamości („Eksportuj ID") wypisuje też kolumny fallbacku, żeby utwór bez MBID w ogóle
  miał się po czym dopasować (F4.5.11).
- **Poza zakresem:** zmiana samego `deriveOverlayKey`, migracja istniejących kluczy w
  `trackOverlays`, ekran naprawczy osieroconych adnotacji (nadal nice-to-have, §7 planu głównego).

**Kryterium odbioru:** na playliście `Quizes/Games` ustawiam `playbackRange` i pole własne na
utworze **bez MBID**, eksportuję CSV, czyszczę nakładkę, importuję plik z powrotem — nakładka wraca
na ten sam utwór, a toast nie zgłasza go jako pominiętego.

**Drugie kryterium odbioru:** testy `trackOverlayKey.spec.ts` przechodzą **bez zmian**. Faza rusza
wyłącznie warstwę CSV; jeśli któryś test klucza wymaga poprawki, znaczy to, że zakres się rozjechał.

---

## 1. Decyzje wykonawcze

| # | Decyzja | Wybór i uzasadnienie |
|---|---|---|
| F4.5.1 | Klucz nakładki | **Zostaje `musicBrainzId ?? albumId\|disc\|track\|title`.** Pomiar pokazuje, że fallback jest zdrowy: 141/141 utworów bez MBID ma unikalny klucz, także 71/71 tych bez `disc` i bez `track`. Nie ma czego naprawiać w `deriveOverlayKey` — problem leży w tym, że import CSV tego klucza nie używa. |
| F4.5.2 | Odrzucone: `song.id` | Losowy przy pierwszym skanie, różny między instancjami (tabela warstw tożsamości, §1 planu głównego). Byłby dobry tylko w obrębie jednej instalacji i **nigdy** w pliku wymiany — a plik jest źródłem prawdy. Rozważany na otwarciu fazy tylko dlatego, że zakładaliśmy brak `albumId`; założenie upadło. |
| F4.5.3 | Odrzucone: `path` | Unikalny na 4826/4826, ale biblioteka jest ułożona **z tagów** (`Artysta/Album/01-04 - Tytuł.flac`) — każda korekta tagu przenosi plik i zrywa klucz, czyli dokładnie ta krucha własność, przed którą chroni PID. Do tego zależy od układu katalogów konkretnej instalacji. |
| F4.5.4 | Import dopasowuje po kluczu, nie po MBID | Wiersz z `musicBrainzId` → klucz to MBID (jak dziś). Wiersz bez MBID, ale z `albumId` i `title` → klucz złożony z kolumn `albumId,discNumber,track,title`, które eksport i tak zapisuje. **To nie jest odwrócenie decyzji z Fazy 1, tylko jej doprecyzowanie**: sprzeciw dotyczył cichego dopasowania *po tekście* — tytuł da się wpisać ręcznie „prawie tak samo" i trafić w zły utwór bez sygnału. `albumId` to 22-znakowy PID, którego nikt nie pisze z ręki: albo trafia dokładnie, albo nie trafia wcale i wiersz ląduje w `unmapped`. Ryzyko, przed którym Faza 1 się broniła, tu nie powstaje. |
| F4.5.5 | `unmapped` zwęża się, nie znika | Wiersz bez MBID **i** bez `albumId` (albo bez `title`) nadal trafia do `unmapped` z `rowIndex`/`title` — np. cudzy arkusz albo ręcznie pisana lista tytułów. Toast rozróżnia trzy liczby: zaimportowane po MBID, zaimportowane po kluczu złożonym, pominięte. |
| F4.5.6 | Kształt `OverlayCsvRow` | `musicBrainzId: string` (dziś nie-opcjonalne, bo *było* kluczem) → `key: string` + `identity: { musicBrainzId?, albumId?, discNumber?, track?, title? }` — **`title` opcjonalny**: w `OverlayKeySource` jest wymagany, bo potrzebuje go gałąź klucza złożonego, ale wiersz CSV z samym MBID-em nie musi mieć kolumny `title` i dziś importuje się poprawnie. Wiersz z MBID → klucz to MBID niezależnie od tytułu; brak `title` uzupełnia istniejąca nakładka (F4.5.7). Klucz liczy `parseOverlayCSV` przez `deriveOverlayKey` — jedno miejsce liczenia klucza w całej appce (dziś import go w ogóle nie woła i składa źródło ręcznie). Trzystanowość `playbackRange` (`undefined` = brak kolumny, `null` = wyczyść) **zostaje nietknięta** — to osobna, już podjęta decyzja Fazy 1. |
| F4.5.7 | Import przestaje zgadywać tożsamość | Dziś `importRow` bierze `albumId/disc/track` z istniejącej nakładki, a dla nowej wpisuje `title: row.musicBrainzId` — świeżo zaimportowana nakładka ma surowy identyfikator zamiast nazwy (dług opisany w Fazie 1). Skoro wiersz niesie `identity`, zapisujemy je wprost; pola brakujące w CSV nadal biorą wartość z istniejącej nakładki, żeby import nie kasował snapshotu. |
| F4.5.8 | Rekey po uzupełnieniu MBID | Recepta z Fazy 1 („uzupełnij `musicbrainz_trackid` w tagach i przeskanuj") zmienia klucz utworu ze złożonego na MBID — i **osieroca nakładkę, którą miała uratować**. Minimalne wyjście: `rekeyOverlays(sources: OverlayKeySource[])` w `libraryOverlay`, wołane po załadowaniu listy utworów albumu/playlisty. Wejściem są `OverlayKeySource`, nie `SubsonicSong` — serwis nie zna dziś typów Navidrome, a mapowanie `song → overlaySource(song)` już robią komponenty (`NavidromeTrackTable.vue`, `NavidromeTrackOverlayDialog.vue`). Dla utworu z MBID: jeśli istnieje nakładka pod jego kluczem złożonym, a pod kluczem MBID nie ma żadnej — przenieś wiersz (`put` na nowym kluczu, `delete` starego) i pokaż toast „Przeniesiono N adnotacji na MBID". Gdy istnieją obie — **nie scalamy**, obie zostają nietknięte; scalanie to ekran naprawczy, który nadal jest poza zakresem. |
| F4.5.9 | Kolizje klucza złożonego | Zostawiamy. Jedyna kolizja na 4826 utworów to realny duplikat tego samego nagrania w dwóch plikach (`.../Please, Don't Touch Anything OST/01. Title Screen.flac` i `Quizes/Games/0002. Please Don't Touch Anything.flac`). Utwory z MBID już dziś dzielą jedną nakładkę między kopiami — dla `playbackRange` to zachowanie raczej pożądane niż błąd. Klucz złożony jest więc spójny z MBID-owym, nie gorszy. |
| F4.5.10 | Format CSV nakładki | **Bez zmian.** `serializeOverlayCSV` już pisze `musicBrainzId, albumId, discNumber, track, title, artist, …`. Zmienia się tylko status `OVERLAY_IDENTITY_COLUMNS`: z „rozpoznawane, żeby nie wpadły do `customFields`, ale ignorowane" na wejście dopasowania. Stare pliki wyeksportowane w Fazie 1 zaimportują się nową ścieżką bez konwersji. |
| F4.5.11 | Eksport tożsamości („Eksportuj ID") | **Dostaje kolumny fallbacku.** `serializeTrackIdentityCSV` pisze dziś `index, musicBrainzId, title` — dla utworu bez MBID zostaje pusta komórka i tytuł, czyli nic, po czym dałoby się go dopasować. To ta sama dziura co na imporcie, tylko w narzędziu pomostowym — a te 21% playlisty konkursowej są właśnie powodem, dla którego ktoś ten plik otwiera. Nowe kolumny: `index, musicBrainzId, albumId, discNumber, track, title`, w kolejności zgodnej z `serializeOverlayCSV`, żeby oba pliki dało się zestawić obok siebie w arkuszu. Sygnatura bez zmian — `SubsonicSong` już niesie te pola. Eksport zostaje eksportem: nie dorabiamy do niego importu, to nadal snapshot do ręcznego dopasowania starego arkusza `sourceId` (Faza 1). |

---

## 2. Zmiany per plik

| Plik | Zmiana |
|---|---|
| `src/lib/csv.ts` | `parseOverlayCSV`: `OVERLAY_INPUT_COLUMNS` przejmuje `albumid/discnumber/track`; wiersz liczy `deriveOverlayKey` i zwraca `key` + `identity`; do `unmapped` trafiają tylko wiersze bez MBID i bez `albumId`/`title`. Komentarz przy `OVERLAY_IDENTITY_COLUMNS` (dziś opisujący decyzję Fazy 1) zostaje przepisany na aktualny stan. `serializeOverlayCSV` bez zmian. |
| `src/lib/trackOverlayKey.ts` | Bez zmian (F4.5.1). |
| `src/services/libraryOverlay.ts` | Nowe `rekeyOverlays(sources: OverlayKeySource[]): Promise<number>` (F4.5.8) — bez importu typów Navidrome, zgodnie z dzisiejszą granicą serwisu. Reszta bez zmian. |
| `src/lib/csv.ts` (eksport tożsamości) | `serializeTrackIdentityCSV`: kolumny `index, musicBrainzId, albumId, discNumber, track, title` (F4.5.11). Wołający — `NavidromeTrackTable.vue:107` — bez zmian. |
| `src/pages/navidrome/components/NavidromeOverlayCsvImportButton.vue` | `importRow` przyjmuje `key`/`identity` zamiast składać źródło z MBID-a; docstring o „CSV niesie tylko `musicBrainzId`" znika; toast rozróżnia dopasowanie po MBID i po kluczu złożonym (F4.5.5). |
| Widok listy utworów (`NavidromeTrackTable.vue` / jego strona) | Wywołanie `rekeyOverlays` po załadowaniu utworów + toast, jeśli coś przeniesiono. |

---

## 3. Testy

### Istniejące — werdykt per test

| Test | Werdykt |
|---|---|
| `csv.spec.ts` — round-trips a row with no custom fields | zostaje |
| `csv.spec.ts` — round-trips custom columns, preserving their original casing | zostaje |
| `csv.spec.ts` — fills a missing custom field with an empty cell | zostaje |
| `csv.spec.ts` — puts a row without musicBrainzId into unmapped, regardless of other fields | **zmienia się** — to jest dokładnie zachowanie, które faza odwraca. Nowa asercja: wiersz bez MBID, ale z `albumId`+`title`, ląduje w `rows` z kluczem złożonym; do `unmapped` idzie dopiero wiersz bez obu |
| `csv.spec.ts` — reports unmapped rows with correct rowIndex when the musicBrainzId column is missing entirely | **zmienia się** — sam brak kolumny `musicBrainzId` już nie wystarcza; test zostaje, ale jego plik wejściowy nie ma też kolumny `albumId` (wtedy `rowIndex` liczy się jak dziś) |
| `csv.spec.ts` — leaves playbackRange as undefined when the column is absent | zostaje — trzystanowość jest poza zakresem fazy (F4.5.6) |
| `csv.spec.ts` — parses playbackRange as null when the column is present but empty | zostaje |
| `csv.spec.ts` — `serializeTrackIdentityCSV` emituje kolumny `index/musicBrainzId/title` | **zmienia się** — nagłówek i wiersze rosną o `albumId,discNumber,track` (F4.5.11); asercja `index` 1-based i kolejności wejściowej zostaje bez zmian, dochodzi asercja, że utwór bez MBID ma wypełniony fallback, a nie samą pustą komórkę |
| `csv.spec.ts` — wiersz z samym `musicBrainzId`, bez kolumny `title` | **do dopisania jako regresja** — dziś działa i musi działać dalej; zmiana kształtu `OverlayCsvRow` (F4.5.6) jest jedynym miejscem, w którym mógłby cicho wypaść |
| `trackOverlayKey.spec.ts` — wszystkie 5 | zostają **bez jednej litery zmiany** (drugie kryterium odbioru) |

### Nowe testy

- wiersz bez MBID z `albumId/discNumber/track/title` → klucz złożony z tych czterech pól;
- wiersz z MBID **i** `albumId` → klucz to MBID (pierwszeństwo, zgodnie z `deriveOverlayKey`);
- wiersz bez MBID, z `albumId`, bez `disc` i bez `track` → klucz z pustymi segmentami (to jest
  zapis pomiaru: 71/71 takich utworów ma unikalny klucz);
- wiersz bez MBID i bez `albumId` → `unmapped` z poprawnym `rowIndex` i `title`;
- **round-trip bez MBID** (kryterium odbioru jako test): nakładka bez MBID →
  `serializeOverlayCSV` → `parseOverlayCSV` → ten sam klucz i te same wartości;
- `importRow` zapisuje `title`/`artist` z CSV, a nie identyfikator jako tytuł (F4.5.7);
- `rekeyOverlays`: utwór, który zyskał MBID, przenosi nakładkę spod klucza złożonego; gdy nakładka
  istnieje pod obydwoma kluczami — obie zostają nietknięte, funkcja zwraca 0 przeniesień.

---

## 4. Założenie do zweryfikowania przed startem: `albumId` a `LibraryID`

Plan główny (§1, tabela warstw tożsamości) mówi wprost: „`album.id` — PID albumu, deterministyczny,
ten sam na każdej instancji". Pomiar potwierdza **połowę** tego zdania:

- **Determinizm z tagów — potwierdzony.** 1411 grup po `mbzAlbumId`; w obrębie jednej biblioteki
  żadna nie rozpada się na dwa `albumId`.
- **Ten sam na każdej instancji — niepotwierdzony.** Jedyny album obecny w dwóch bibliotekach tej
  samej instancji (`Hotline Miami 2: Wrong Number`, biblioteki 1 i 3) ma **dwa różne `albumId`**
  mimo identycznego `mbzAlbumId`. Najprawdopodobniej w PID albumu siedzi `LibraryID` — ale różni się
  tam także `releaseDate`, więc to poszlaka, nie dowód. `/api/config` na tej instancji zwraca 404,
  więc konfiguracji `PID.Album` nie da się odczytać przez API.

Za przenośnością przemawia praktyka: `navidrome-sync-ratings.mjs` (skrypt użytkownika) dopasowuje
utwory bez MBID **między dwiema instancjami** dokładnie kluczem `albumId|disc|track|title` i działa.
To wystarczy, żeby na tym zbudować fazę; nie wystarczy, żeby pisać to jako fakt.

**Weryfikacja (kilka minut, przed startem fazy):** na obu instancjach wykonać
`GET /rest/search3?query=<nazwa albumu bez MBID>&albumCount=1&…` (uwierzytelnienie jak w skrypcie
synchronizacji — dane logowania zostają poza repo) i porównać `album.id`.

- **Zgodne** → zakres bez zmian, a zdanie w §1 planu głównego zyskuje potwierdzenie.
- **Różne** → klucz złożony jest przenośny tylko w obrębie instancji. Round-trip CSV (wartość tej
  fazy) nadal działa, bo eksport i import robi ta sama instancja; traci natomiast moc obietnica
  z Fazy 1 „przełączenie na drugą instancję zachowuje wszystkie adnotacje" dla utworów bez MBID.
  Wtedy — i tylko wtedy — otwiera się osobna decyzja: klucz tekstowy
  `albumArtist|album|disc|track|title` zamiast `albumId`. To **zmiana `deriveOverlayKey` z migracją
  istniejących kluczy w `trackOverlays`** i powrót sprzeciwu z Fazy 1 dla wierszy pisanych ręcznie,
  więc świadomie nie jest częścią tego zakresu — wchodzi jako osobna faza, jeśli pomiar tego zażąda.

---

## 5. Weryfikacja

- `pnpm lint:fix`, `pnpm type-check`, `pnpm vitest run` na całym projekcie.
- Ręcznie, na playliście `Quizes/Games` (156 utworów, 33 bez MBID): na utworze bez MBID (np.
  „Main Theme" z `Cities: Skylines Official Soundtrack`) ustawić `playbackRange` i pole własne →
  eksport CSV → usunąć nakładkę → import tego samego pliku → nakładka wraca na ten sam utwór,
  a toast pokazuje ją jako dopasowaną po kluczu złożonym, nie jako pominiętą.
- Ręcznie, „Eksportuj ID" na tej samej playliście: 33 wiersze bez MBID mają wypełnione
  `albumId`/`track`, więc da się je zestawić ze starym arkuszem (F4.5.11).
- Ręcznie, negatywnie: usunąć z pliku nakładki kolumny `musicBrainzId` **i** `albumId` → import
  zgłasza wszystkie wiersze jako pominięte i nic nie zapisuje.
- Ręcznie, rekey: dopisać `musicbrainz_trackid` do tagów jednego utworu z nakładką, przeskanować
  Navidrome, wejść na listę utworów → toast o przeniesieniu, nakładka nadal widoczna przy utworze.

---

## 6. Stan pozostałych dokumentów

Liczby z pomiaru są już wpisane w miejsca, które opierały się na starym „<1%": `plan implementacji`
§1.1 (stan biblioteki), §1 (wiersz `album.id` w tabeli warstw tożsamości), §5 (tabela faz), §6
(ryzyko osierocenia) i akapit o ryzyku przy modelu danych, oraz `Faza 1` (wiersz decyzji o fallbacku
w imporcie CSV). Żaden z tych dokumentów nie czeka na wykonanie tej fazy — czekają na nią wyłącznie
pliki wymienione w §2.
