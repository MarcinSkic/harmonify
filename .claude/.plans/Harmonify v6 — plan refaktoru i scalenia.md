# Harmonify v6 — plan refaktoru i scalenia singleplayer z multiplayerem

> Dokument wykonawczy. Decyzje, na których stoi (S1–S12), i ich uzasadnienia —
> [Harmonify v6 — decyzje silnik i dystrybucja](./Harmonify%20v6%20—%20decyzje%20silnik%20i%20dystrybucja.md).
> Wymagania biznesowe — [Harmonify v6](./Harmonify%20v6.md). Data: 2026-11-20, aktualizacja: 2026-12-25
> (kategorie wielowymiarowe na `main`: [4-nested-categories](./4-nested-categories.md),
> [5-optional-dimensions](./5-optional-dimensions.md)).

## Stan

- **Faza 1 (1.1–1.10) — zrobiona i scalona do `main`** (PR #57; szczegóły: [1.6](./Harmonify%20v6%20—%20krok%201.6.md),
  [1.7](./Harmonify%20v6%20—%20krok%201.7.md),
  [1.8](./Harmonify%20v6%20—%20krok%201.8.md),
  [1.9](./Harmonify%20v6%20—%20krok%201.9.md),
  [1.10](./Harmonify%20v6%20—%20krok%201.10.md)). Od 1.7 „zestaw kategorii” nazywa się „konkurs”
  (`Contest`, tabela `contests`); „zestaw” w wierszach pozostałych kroków
  to ten sam konkurs.
- `e2e/local-mode.spec.ts` napisany od nowa: pełna partia losowa i w kategoriach na udawanym
  Navidrome (`pnpm test:e2e`). `e2e/contests.spec.ts`: budowanie konkursu od
  zera, przeciąganie, kopiowanie, ustawienia gry konkursu i start gry. Z IndexedDB czyta tylko
  `storedGameSettings` (`e2e/localGame.ts`): ustawienia rozpoczętej gry.
- **Faza 2 (2.1–2.7) — zrobiona** (szczegóły: [2.1](./Harmonify%20v6%20—%20krok%202.1.md),
  [2.2](./Harmonify%20v6%20—%20krok%202.2.md), [2.3–2.7](./Harmonify%20v6%20—%20kroki%202.3–2.7.md)).
  Wszystkie reguły gry leżą w `src/engine/`, który importuje tylko `zod` i nie losuje sam. Testy
  w `__tests__/api/` są specyfikacją dla portu, `__tests__/unit/` sprawdza wnętrze.
- Nowe sprawy trafiają odtąd do [issues](https://github.com/MarcinSkic/harmonify/issues)
  ([zasady](../docs/issues.md)), a to, co jest w tym planie, zostaje tutaj. Z Fazy 2: #59 (blokada przy
  „No streak”) i #60 (przejęcie rozpoznawane po przycisku).
- **Faza 3 (3.1–3.6) — zrobiona** (szczegóły: [3.1–3.6](./Harmonify%20v6%20—%20kroki%203.1–3.6.md)).
  Zapis stanu idzie przez interfejsy z `src/repositories/`, a o Dexie wiedzą tylko `src/db/`
  i `src/repositories/` (pilnuje tego lint). Druga implementacja musi przejść te same testy kontraktu.
  Kryterium 3.3 zawężone do store'u: `GameListItem` i `GameResultTabs` przechodzą w 4.1.
  `HomeView` usuwa grę przez `gameRepository`: na końcu fazy spóźnione `resumeGame` przestało zmieniać
  store po wyjściu z gry, więc `deleteGame` zniknęło ze store'u.
- **Faza 4 (4.1–4.7) — zrobiona** (szczegóły: [4.1](./Harmonify%20v6%20—%20krok%204.1.md),
  [4.2–4.7](./Harmonify%20v6%20—%20kroki%204.2–4.7.md)). Wspólne komponenty,
  `useCoverArt` i store `musicPlayer` leżą w `src/`, a slice'y nie importują od siebie nawzajem.
  Wyjątek: test `HomeView.spec.ts` używa store'u gry. Wspólna gra leży w `src/pages/game/`
  pod `/game`, a dawny multiplayer w `src/pages/room/` pod `/room`; adres WebSocket `/game/<pokój>`
  należy do `harmonify-api` i się nie zmienił. Zamiast `localGame.ts` są cztery store'y, a prowadzi
  je `gameFlow`.
- Następny krok: 5.1 (kontrakt pokoju i nowy serwer: [5.1](./Harmonify%20v6%20—%20krok%205.1.md); lobby: [5.2](./Harmonify%20v6%20—%20krok%205.2.md)).
- Gałąź fazy 5: `feat/v6-faza-5-multiplayer`, w obu repozytoriach. Użytkownik sprawdza na bieżąco w kilku
  kartach przeglądarki, a commit jest po jego teście. Przystanki: 5.1–5.2, 5.3–5.4, 5.5, 5.6, 5.7–5.8.
  Test z prawdziwymi telefonami na końcu fazy.
- **Gałęzie: jedna na fazę**, od aktualnego `main`, na końcu fazy PR do `main`. Faza 4:
  `feat/v6-faza-4-wspolna-gra`.
- `pnpm build` naprawiony na `main` (PR #56): bez `vite-plugin-vercel` aplikacja trafia do `dist/`.
- Strona na żywo wdraża się z gałęzi `production`, nie z `main`. Aktualizacja `production` dopiero, gdy
  strona ma pokazywać v6.

## Zasady wykonania

- Każdy krok jest na tyle mały, żeby dało się go przeczytać i zrozumieć przed następnym. Po każdym
  kroku krótkie wyjaśnienie: co się zmieniło i dlaczego.
- Każdy krok kończy się zielonym `pnpm type-check`, `pnpm lint`, `pnpm vitest run`
  i działającym kryterium „Działa:". Singleplayer (`e2e/local-mode.spec.ts`) działa po każdym
  kroku; multiplayer nie działa od kroku 1.4 do Fazy 5 (decyzja z §8 dokumentu decyzji).
- Commit, push i PR wyłącznie na wyraźne polecenie.
- Świeży start (S10): kod-most między trybami, migracje Dexie i typy utrzymywane dla gier sprzed
  v5 usuwamy, zamiast je podtrzymywać.
- Konwencje czytamy ze `stores/`, `services/`, `pages/` i `engine/`.

## Fazy

| Faza | Wartość — „po tej fazie…" |
|---|---|
| 1 | W kodzie jest tylko Navidrome: bez Spotify, bez starej biblioteki, z nową bazą bez migracji; zestaw jest pełnym konkursem z własnymi kategoriami |
| 2 | Reguły gry żyją w jednym module, gotowym do wywołania przez dowolny orkiestrator i do portu na Rusta |
| 3 | Zapis stanu idzie przez interfejsy repozytoriów — implementację da się podmienić (SQLite w Tauri) |
| 4 | Jedna gra z podzielonymi store'ami i wspólnymi komponentami, przygotowana na graczy w pokoju |
| 5 | Prowadzący gra z kategoriami w pokoju, gracze dołączają z telefonów |

---

## Faza 1 — Jeden świat danych

Dziś istnieją dwie biblioteki: stara (`db.tracks`, `db.playlists`, import ze Spotify, CSV starej
biblioteki — slice `/library`) i Navidrome z nakładką. Ze starej korzysta wyłącznie multiplayer.
Kategorie i zestawy mieszkają w slice'ie `/library` i w `LibraryService`, obok CRUD-a starej
biblioteki, więc trzeba je najpierw wyprowadzić.

| Krok | Co | Działa: |
|---|---|---|
| 1.1 | CRUD kategorii, zestawów i ich wymiarów (`addCategory` … `exportAllCategorySets`) przechodzi z `LibraryService` do `ContestService` (`services/contest.ts`); `getCategoriesForPlaylists` (kategorie playlistowe) znika | edycja, import i eksport kategorii i zestawów jak dziś; `stores/categories` i `stores/categorySets` nie importują `LibraryService` |
| 1.2 | Widoki kategorii i zestawów przechodzą z `pages/library/categories/` do slice'a `pages/contests/`; trasy: `/contests` (zestawy, wejście z nowego kafelka na Home) i `/contests/categories`, zamiast `/library/category-sets` i `/library/categories`, bez przekierowań. Zestawy stają się ekranem głównym slice'a: wstecz prowadzi z nich na Home, a z kategorii do zestawów. Samo przeniesienie, bez dopracowywania — ekran kategorii znika w 1.7 | ekrany zestawów i kategorii otwierają się z Home i z nawigacji pod nowymi ścieżkami |
| 1.3 | Runda singleplayera przestaje udawać `Track` starej biblioteki: `toDisplayTrack` zwraca typ wyświetlania rundy zbudowany z `FrozenNavidromeTrack`; `LocalResultView` przestaje czytać `db.playlists`; znika gałąź `source: 'library'` w `finishGame` | pełna partia singleplayer w obu trybach, zapis wyniku, widok wyników |
| 1.4 | Usunięcie starej biblioteki: slice `/library` (bez kategorii), `stores/library`, reszta `LibraryService`, `LibraryImportService`, `LibraryTrackPicker`, CSV starej biblioteki (`parseCSV` / `applyCSVToPlaylist`, z zachowaniem CSV nakładki). Razem z nią odpięcie zestawu od playlist: `PlaylistSetPicker`, `playlist.categorySetId` i sprzątanie `db.playlists` w `ContestService.deleteCategorySet` | build przechodzi; singleplayer i edycja nakładki Navidrome bez zmian; multiplayer nie da się wystartować (zaakceptowane) |
| 1.5 | Usunięcie Spotify: `SpotifyPlayer`, `services/spotify`, `lib/spotify`, `lib/track`, `stores/spotifyLibrary` (razem z licznikiem utworów w `GameDataForm`), `useLoadSpotifyLibrary`, `components/spotify`, slice `disclaimer`, `api/token/*`, `VITE_SPOTIFY_URL`, zależność od cookies. Schematy wiadomości WebSocket (`types/game.ts`, `types/message.ts`) zostają nietknięte — to kontrakt z `harmonify-api`, przepisywany w Fazie 5 | build i lint bez śladu Spotify poza schematami wiadomości; `MusicPlayer` ma jedną implementację (`PreviewPlayer`) |
| 1.6 | Nowa baza z zestawem jako właścicielem kategorii (S12): inna nazwa IndexedDB, jedna wersja schematu, od razu w docelowym kształcie. Kategorie leżą w wymiarach zestawu (`dimensions[].categories`, kolejność z pozycji w tablicy, nazwa unikalna w zestawie), więc tabele `categories` i `categorySetMembers` oraz `stores/categories` znikają; schemat zestawu ma też miejsce na ustawienia gry z 1.8. Zostają `trackOverlays`, `overlayFields`, `categorySets`, `localGames`, `gameResults`, `linkPreviews`. Jeden plik JSON na cały konkurs zamiast osobnych plików kategorii i zestawów. Gra zamraża przy starcie także nazwy, opisy i `match` kategorii, które dziś czyta w trakcie partii z `categoriesStore`. Gra i zapisany wynik trzymają identyfikator okładki (`coverArt`) zamiast gotowego adresu, a adres powstaje dopiero przy wyświetlaniu: dziś `albumImageUrl` rundy i `imageUrl` źródeł niosą nazwę użytkownika i token Subsonic, które trafiają do bazy i do eksportowanego JSON-a wyniku. Anonimowego linku Navidrome (patrz „Okładki u graczy" w Fazie 5) też nie zapisujemy: zawiera adres serwera i przestaje działać, gdy ten adres się zmieni. Znikają migracje v1–v9 i ich testy (`migration-v7/v8/v9.spec.ts`). Edytor dostaje tylko tyle zmian, ile trzeba, żeby działał | czysta przeglądarka startuje bez błędów; eksport → import konkursu odtwarza kategorie, mnożniki, punkty bazowe i wymiary (także opcjonalne); ta sama nazwa kategorii w dwóch zestawach może mieć inny mnożnik; import CSV nakładki działa; edycja zestawu w trakcie partii jej nie zmienia; wyeksportowany wynik nie zawiera nazwy użytkownika, tokenu ani adresu serwera Navidrome, a okładki w historii nadal się wyświetlają |
| 1.6a | Przeniesienie dotychczasowych konkursów: jednorazowy skrypt poza aplikacją łączy stare pliki JSON (kategorie + zestawy) w nowe pliki konkursów. Aplikacja nie dostaje kodu czytającego stary format (S10). Pliki trzeba wyeksportować **przed** wejściem 1.6 | stare zestawy po konwersji i imporcie mają te same wymiary, mnożniki i punkty bazowe |
| 1.7 | Edytor konkursu ([szczegóły](./Harmonify%20v6%20—%20krok%201.7.md)): „zestaw kategorii” to teraz „konkurs” w UI, kodzie i bazie (wersja 2: pusta tabela `contests` zamiast `categorySets`, bez przenoszenia danych). Lista konkursów jako siatka kart, każdy konkurs ma własną stronę `/contests/:id`: kafelki kategorii w siatce podzielonej na wymiary, przeciąganie w wymiarze i między wymiarami (na telefonie menu), kopiowanie kategorii z innego konkursu, duplikowanie całego konkursu. Osobny ekran kategorii i `CategorySetCategoryPicker` zniknęły już w 1.6 | konkurs da się zbudować od zera na jednej stronie; zmiana skopiowanej kategorii albo duplikatu nie rusza oryginału |
| 1.8 | Ustawienia gry w zestawie (wymaganie „System kategorii" w [Harmonify v6](./Harmonify%20v6.md)): zestaw niesie już wymiary z kategoriami, `basePoints`, `valueLimitations` i `minDistances`; dochodzą pozostałe ustawienia gry w trybie kategorii (długość odtwarzanego fragmentu, punkty bonusowe, limit kategorii itd.; bez `standardPoints`, które działa tylko w trybie losowym). Te dochodzące to wartości domyślne, nie blokada — wczytują się do ustawień gry **tylko przy pierwszym wybraniu zestawu**, potem gracz może je nadpisać i zestaw ich ponownie nie nadpisuje. Ustawienia są częścią importu i eksportu JSON zestawu | wybranie zestawu w setupie wypełnia ustawienia gry wartościami z zestawu; zmiana ustawienia przez gracza przetrwa ponowne wejście w setup; eksport → import zestawu zachowuje ustawienia |
| 1.9 | Sprzątanie typów utrzymywanych dla starych gier: `PlaylistBasedCategory`, `ephemeralCategories`, `selectedPlaylistIds`, `source`, martwe ustawienia `generatePlaylistCategories` i `generatedCategoryPoints`; opcjonalności istniejące tylko dla starych gier (`navidromeTracks ?? {}`, `fields ?? {}`, `minDistances ?? []`, `initialCounts[…] ?? count`). Razem z tymi zabezpieczeniami znikają komentarze o grach sprzed migracji, z Fazy 1–2 i ze starej biblioteki. `dimensions` i `basePoints` w `LocalGame` zostają opcjonalne — tryb losowy ich nie ma | partia od setupu do wyniku; wznowienie gry po przeładowaniu |
| 1.10 | Dokumentacja: `CLAUDE.md` i `architectural_patterns.md` frontu opisują stan bez Spotify i starej biblioteki | — |

---

## Faza 2 — Silnik jako moduł

Reguły leżą dziś w dwóch miejscach (`src/lib/` i `src/pages/local/engine/`), losowość jest ukryta
w `createPool`, `createCategoryPool` i `combinationCandidates`, a przygotowanie puli gry (`shuffle` →
`applyValuesLimitations`) siedzi w `LocalSetupView.vue`. Część reguł wymiarów mieszka w `localGame.ts`:
zamrożenie zestawu przy starcie, sprawdzenie wybranej kombinacji i zużycie limitu `once`.

| Krok | Co | Działa: |
|---|---|---|
| 2.1 | Nowy katalog modułu silnika z publicznym barrelem; przeniesienie `categoryPredicate`, `categoryCoverage`, `valuesLimitations`, `minDistance`, `shuffle` i plików `engine/` (`trackPool`, `categoryPool`, `categoryLimits`, `frozenTrackSearch`) razem z testami — bez zmiany kodu. `navidromeTrack.ts` (`toDisplayTrack`) do silnika nie wchodzi: woła `NavidromeService`, zostaje po stronie gry | wszystkie testy silnika przechodzą z nowych ścieżek; `@/pages/local/engine` nie istnieje |
| 2.2 | Moduł silnika nie importuje nic spoza siebie poza `zod` i schematami; typy danych, na których pracuje, mają w nim własne schematy albo są importowane jednym kierunkiem (reguła lint `no-restricted-imports` pilnuje Vue, Pinii, Dexie i `@/stores`, `@/services`, `@/db`) | lint pada na próbę importu Vue/Dexie w silniku |
| 2.3 | Losowość jako parametr: `createPool`, `createCategoryPool`, `shuffle` i `pickFromCategories` (tasuje przez `combinationCandidates`, gdy wszystkie wymiary są wylosowane) przyjmują źródło losowości; wywołujący podaje `Math.random`. Sprawdzenie, czy kombinacja ma utwory (`_blockReason` w store), nie potrzebuje losowości — dostaje osobną funkcję bez tasowania | testy losowania są deterministyczne (stałe ziarno), partia gra jak dziś |
| 2.4 | `prepareGamePool(tracks, limitations, random)` w silniku: tasowanie → `applyValuesLimitations` → przycięta pula; `LocalSetupView` woła tę jedną funkcję. Raport pokrycia (`buildCoverageReport`: wymiary, `basePoints`, liczba rund) liczy się osobno z gotowej puli, żeby zmiana liczby rund nie losowała cięcia od nowa | ekran setupu pokazuje te same liczby pokrycia i to samo cięcie; zmiana liczby rund nie zmienia puli; test funkcji w silniku |
| 2.4a | Start gry w kategorie jako funkcja silnika — dziś w `createNavidromeGame`: `freezeDimensions` → `createCategoryPool` → `isCategoryPoolExhausted` → `initialCounts` razem z kafelkami „Random" | start gry i pierścienie postępu jak dziś; zestaw bez grywalnej kombinacji nadal nie startuje; test w silniku |
| 2.4b | Zagranie kombinacji jako funkcja silnika — dziś w `pickCombination`: kompletność wyboru, blokada przez limit, `pickFromCategories`, zapis zużycia `once` i zwolnienie rundy w pełni w ciemno. Store zostaje z wyborem w toku i nazwami kategorii | limity `no-streak` i `once` oraz runda w ciemno działają jak dziś; test w silniku |
| 2.5 | Wymuszenie utworu (cheat) jako funkcja silnika — dziś zdejmowanie utworu ze wszystkich pul jest skopiowane w `playSpecificTrack` z `pickFromCategories` | cheat działa jak dziś; logika zdejmowania utworu jest w jednym miejscu |
| 2.6 | Punktacja rundy jako funkcja silnika: `computeResult` z `localGame.ts` (klasyfikacja `full` / `takeover` / `artist` / `none`), liczona od punktów kombinacji (`combinationPoints`). Połowa za przejęcie jest dziś policzona osobno w `computeResult` i w `ScoringForm` — zostaje w jednym miejscu, bo w 5.5 staje się ustawieniem | wynik rundy klasyfikowany jak dziś; test w silniku |
| 2.7 | Testy w dwóch warstwach: specyfikacje publicznego API modułu (te, które przy porcie zostaną uruchomione na WASM) oddzielone katalogiem od testów jednostkowych funkcji wewnętrznych | `pnpm vitest run` przechodzi; podział widoczny w strukturze katalogów |

---

## Faza 3 — Warstwa danych

`localGames` i `gameResults` nie mają warstwy serwisu; `localGame.ts`, `beforeLocalGameEnter`
i część widoków wołają `db` bezpośrednio. `home/` i `results/` importują `useLocalGameStore`
przez granicę slice'a tylko po CRUD wyników.

| Krok | Co | Działa: |
|---|---|---|
| 3.1 | Projekt interfejsu repozytorium: odczyt i zapis jako `Promise`, obserwacja zmian przez własną subskrypcję (implementacja Dexie owija `liveQuery`, SQLite będzie powiadamiać sama); `useLiveQuery` przyjmuje subskrypcję zamiast zapytania Dexie | `useLiveQuery` działa na nowym kontrakcie; istniejące store'y bez zmian zachowania |
| 3.2 | Repozytorium gier (`localGames`) z implementacją Dexie; store gry i `beforeLocalGameEnter` przechodzą na nie | tworzenie, wznowienie, lista niedokończonych gier, usuwanie gry |
| 3.3 | Repozytorium wyników (`gameResults`) z eksportem i importem JSON; `results/` używa go zamiast `useLocalGameStore` | lista i szczegóły wyników, eksport i import; `results/` i `home/` nie importują `useLocalGameStore` (`home/` od poprawki na końcu fazy) |
| 3.4 | Repozytorium zestawów (razem z wymiarami i kategoriami w środku) — serwis z 1.1 pracuje przez nie. Import pliku z kilkoma konkursami pozostaje niepodzielny | edycja, import i eksport konkursów |
| 3.5 | Repozytoria nakładki, pól nakładki i podglądów (`libraryOverlay`, `overlayFields`, `link-preview`) | edycja nakładki, CSV nakładki, podglądy okładek w rundzie |
| 3.6 | Żaden plik poza implementacjami Dexie nie importuje `@/db` (reguła lint) | lint pada na import `@/db` w widoku lub store |

---

## Faza 4 — Wspólna gra

`localGame.ts` (~720 linii) prowadzi naraz cykl gry, kategorie, picker wymiarów, punktację, drużyny
i zapis.
Wspólne komponenty (`PreviewPlayer`, `musicPlayer`, `AudioVisualizer`, `BaseDisplay`,
`VolumeInput`, `Settings`) leżą w `/game`, a `GameListItem` i `GameResultTabs` w `/local`, choć
używają ich inne slice'y.

| Krok | Co | Działa: |
|---|---|---|
| 4.1 | Promocja wspólnych komponentów i store'u `musicPlayer` do `src/` | singleplayer i Home bez importów z `@/pages/game` ani `@/pages/local` poza własnym slice'em |
| 4.2 | Drużyny z `localGame.ts` do osobnego store'u (dodawanie, wyłączanie, tura, przejęcie) | zarządzanie drużynami w trakcie gry jak dziś |
| 4.2a | Stan pickera do osobnego store'u: wybór w toku (`pickerSelection`), `pickerDimensions`, `selectionPoints`, `selectionBlockReason`; `pickerTiles.ts` bierze typy stamtąd | wybór w kilku wymiarach, kafelek „Random", liczniki i blokady jak dziś |
| 4.3 | Cykl gry (fazy rundy: wybór kategorii → gra → odpowiedź → punkty → ranking) jako orkiestrator wołający silnik i repozytorium gier; `localGame.ts` znika | pełna partia w obu trybach, wznowienie po przeładowaniu |
| 4.3a | Wejście do gry i wyjście z niej, na nowym orkiestratorze (sprawy sprzed Fazy 3, znalezione w kodzie przy naprawie spóźnionego `resumeGame`, do odtworzenia testem przed poprawką): (1) wyjście z setupu zaraz po „Play!”, gdy trwa jeszcze `turnOn()` w `handleGameStart`, i tak tworzy grę i wciąga gracza z powrotem do rundy; (2) skok w historii przeglądarki prosto z rundy jednej gry do rundy innej używa tego samego komponentu, więc zostaje poprzednia gra (`useRouteGame` czyta adres tylko raz); (3) po cofnięciu z rundy do setupu gra zostaje w store, więc nagłówek może ją jeszcze pokazywać | wyjście z setupu w trakcie startu nie tworzy gry i nie przenosi do rundy; adres rundy zawsze pokazuje swoją grę; nagłówek setupu nie pokazuje gry, z której się wyszło |
| 4.4 | Podział plików powyżej 300 linii: `LocalGameSettingsForm.vue` (395), `LocalSetupView.vue` (390), `ValueLimitationEditDialog.vue` (323), `NavidromeTrackOverlayDialog.vue` (304) i każdy, który przekracza próg po przeniesieniach (dziś także `categoryPool.ts` 396; `csv.ts` i `contestJson.ts`, dawny `categoryJson.ts`, są już poniżej progu) | wygląd i zachowanie setupu i dialogów bez zmian |
| 4.6 | Zmiana nazwy slice'a `/local` na nazwę wspólnej gry, trasy i barrel | partia od Home do wyniku pod nowymi trasami |
| 4.7 | Dokumentacja: `architectural_patterns.md` — sekcja silnika, repozytoriów i orkiestratora zamiast „Known debt" o `/local` | — |

---

## Faza 5 — Multiplayer na Navidrome

Format: singleplayer ze zdalnymi graczami (S9). Muzyka gra u prowadzącego, silnik działa u klienta
prowadzącego, `harmonify-api` przekazuje wiadomości (wariant przejściowy z S2). Zmiany obejmują
dwa repozytoria; kroki serwera są w `harmonify-api` (C#).

| Krok | Co | Działa: |
|---|---|---|
| 5.1 | `harmonify-api`: usunięcie modelu `Track` w kształcie Spotify, `StartGame` z listą utworów, timerów rund i punktacji `GetRoundResult`; serwer trzyma pokój, graczy i drużyny | serwer buduje się i przyjmuje połączenia; zakładanie i dołączanie do pokoju |
| 5.2 | Lobby: gracz wchodzi jako widz (S9a), zakłada drużynę albo dołącza do istniejącej; prowadzący też zakłada drużyny. Wiadomości WebSocket i schematy Zod po stronie frontu | prowadzący i dwa telefony: widzowie, założenie drużyny, dołączenie, lista drużyn u wszystkich |
| 5.3 | Interfejs „gdzie są gracze”: przez niego gra ogłasza stan rundy i przyjmuje odpowiedzi drużyn. Podpina się do `_enterPhase` w `src/pages/game/stores/gameFlow.ts`, jedynego miejsca, w którym zmienia się faza rundy. Implementacja lokalna (jedno urządzenie, odpowiedzi na głos) to puste operacje | singleplayer gra przez implementację lokalną bez zmian zachowania |
| 5.4 | Start gry w pokoju z wspólnego setupu: implementacja „gracze w pokoju" interfejsu z 5.3; prowadzący ogłasza stan rundy (numer, wybrana kombinacja kategorii z `?` przy wylosowanych wymiarach, jej punkty, faza — bez tożsamości utworu przed odpowiedzią) | telefony widzą numer rundy, kombinację i fazę zgodnie z ekranem prowadzącego |
| 5.5 | Odpowiedzi: otwarte pole na telefonie (S9b); serwer przyjmuje pierwszą odpowiedź drużyny, kolejne odrzuca; prowadzący widzi odpowiedzi w kolejności nadejścia | dwie drużyny odpowiadają, prowadzący widzi po jednej odpowiedzi na drużynę, w kolejności |
| 5.6 | Punktacja w pokoju (S9c): wszystkie drużyny odpowiadają jednocześnie, bez koła przejęcia; ustawienie procentu punktów kombinacji dla drużyn spoza tury (domyślnie 25%), od którego liczy się też próg `takeover` | prowadzący przyznaje punkty z podpowiedzią limitu; ranking u wszystkich |
| 5.7 | Koniec gry: wynik zapisany u prowadzącego, gracze widzą ranking końcowy; wyjście i powrót gracza oraz prowadzącego | partia w pokoju od lobby do wyniku; ponowne dołączenie gracza w trakcie |
| 5.8 | Usunięcie starego przebiegu gry z frontu: widoki `/room` (round, roundResult, result), stare schematy wiadomości, `gameData` i `result` w obecnym kształcie. **Komponenty formatu wyścigowego zostają** (m.in. `SearchInput`, `CircularTimer`, `AutoplayButton`, `PlayerResults`, `PlayedTrack`) jako baza pod opcje gry z S9 — punktację z czasu i odpowiedzi przez podpowiedzi; zależności od usuwanych schematów zastępują ich własne propsy | build bez starego przebiegu gry; komponenty wyścigowe kompilują się bez starych schematów; `CLAUDE.md` frontu opisuje nowy multiplayer |

Wymiana wiadomości z kroków 5.2–5.7 jest projektowana w kroku 5.1 jako jeden kontrakt i zapisana
w tym planie, zanim powstanie kod po którejkolwiek stronie.

**Okładki u graczy.** Telefony nie są zalogowane do Navidrome, a adres `getCoverArt` niesie nazwę
użytkownika i token prowadzącego, więc nie wolno go im wysyłać. Rozwiązanie takie jak w Feishinie
(okładki dla Discorda):

- Klient prowadzącego woła `getAlbumInfo2` z `albumId` utworu i dostaje podpisany link
  `/share/img/<kod>`: bez logowania, bez danych użytkownika, bez terminu ważności, działa też przy
  wyłączonym `EnableSharing`. Kod podpisuje serwer, więc linku nie da się zbudować z samego
  `coverArt`.
- Link pobieramy przy starcie rundy, a graczom wysyłamy dopiero z odpowiedzią, bo zdradza utwór.
- Gdy linku nie ma albo obraz się nie wczyta, telefon pokazuje ikonę zastępczą.
- Adres w linku to `ShareURL` z konfiguracji Navidrome, a bez niego zwykle ten, pod którym łączy się
  prowadzący. Musi być dostępny z telefonów graczy; poznają oni przez to adres serwera.
- Link dotyczy okładki albumu, nie osobnej okładki utworu.
- Do sprawdzenia przed 5.1 na prawdziwym serwerze: czy `/share/img` odpowiada bez logowania i jak
  szybko działa `getAlbumInfo2` (może pytać zewnętrzne serwisy o opis albumu). Dotąd potwierdzone
  tylko w kodzie Navidrome; `getCoverArt` bez logowania serwer 0.66.0 odrzucił.
