# Harmonify v6 — plan refaktoru i scalenia singleplayer z multiplayerem

> Dokument wykonawczy. Decyzje, na których stoi (S1–S11), i ich uzasadnienia —
> [Harmonify v6 — decyzje silnik i dystrybucja](./Harmonify%20v6%20—%20decyzje%20silnik%20i%20dystrybucja.md).
> Wymagania biznesowe — [Harmonify v6](./Harmonify%20v6.md). Data: 2026-11-20.

## Zasady wykonania

- Każdy krok jest na tyle mały, żeby dało się go przeczytać i zrozumieć przed następnym. Po każdym
  kroku krótkie wyjaśnienie: co się zmieniło i dlaczego.
- Każdy krok kończy się zielonym `pnpm type-check`, `pnpm lint`, `pnpm vitest run`
  i działającym kryterium „Działa:". Singleplayer (`e2e/local-mode.spec.ts`) działa po każdym
  kroku; multiplayer nie działa od kroku 1.4 do Fazy 5 (decyzja z §8 dokumentu decyzji).
- Commit, push i PR wyłącznie na wyraźne polecenie.
- Świeży start (S10): kod-most między trybami, migracje Dexie i typy utrzymywane dla gier sprzed
  v5 usuwamy, zamiast je podtrzymywać.
- Konwencje czytamy ze `stores/`, `services/`, `library/` (do Fazy 1), `game/` i `engine/`;
  slice `/local` nie jest wzorcem.

## Fazy

| Faza | Wartość — „po tej fazie…" |
|---|---|
| 1 | W kodzie jest tylko Navidrome: bez Spotify, bez starej biblioteki, z nową bazą bez migracji |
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
| 1.1 | CRUD kategorii i zestawów (`addCategory` … `exportAllCategorySets`) przechodzi z `LibraryService` do własnego serwisu; `getCategoriesForPlaylists` (kategorie playlistowe) znika | edycja, import i eksport kategorii i zestawów jak dziś; `stores/categories` i `stores/categorySets` nie importują `LibraryService` |
| 1.2 | Widoki kategorii i zestawów przechodzą z `pages/library/categories/` do własnego slice'a; trasy `/library/categories` i `/library/category-sets` dostają nowe ścieżki | ekrany kategorii otwierają się z Home i z nawigacji pod nowymi ścieżkami |
| 1.3 | Runda singleplayera przestaje udawać `Track` starej biblioteki: `toDisplayTrack` zwraca typ wyświetlania rundy zbudowany z `FrozenNavidromeTrack`; `LocalResultView` przestaje czytać `db.playlists`; znika gałąź `source: 'library'` w `finishGame` | pełna partia singleplayer w obu trybach, zapis wyniku, widok wyników |
| 1.4 | Usunięcie starej biblioteki: slice `/library` (bez kategorii), `stores/library`, reszta `LibraryService`, `LibraryImportService`, `LibraryTrackPicker`, CSV starej biblioteki (`parseCSV` / `applyCSVToPlaylist`, z zachowaniem CSV nakładki) | build przechodzi; singleplayer i edycja nakładki Navidrome bez zmian; multiplayer nie da się wystartować (zaakceptowane) |
| 1.5 | Usunięcie Spotify: `SpotifyPlayer`, `services/spotify`, `lib/spotify`, `lib/track`, `stores/spotifyLibrary`, `useLoadSpotifyLibrary`, `components/spotify`, slice `disclaimer`, `api/token/*`, `VITE_SPOTIFY_URL`, zależność od cookies. Schematy wiadomości WebSocket (`types/game.ts`, `types/message.ts`) zostają nietknięte — to kontrakt z `harmonify-api`, przepisywany w Fazie 5 | build i lint bez śladu Spotify poza schematami wiadomości; `MusicPlayer` ma jedną implementację (`PreviewPlayer`) |
| 1.6 | Nowa baza: inna nazwa IndexedDB, jedna wersja schematu, tylko tabele w użyciu (`trackOverlays`, `overlayFields`, `categories`, `categorySets`, `categorySetMembers`, `localGames`, `gameResults`, `linkPreviews`); znikają migracje v1–v7 i ich testy (`migration-v7.spec.ts`) | czysta przeglądarka startuje bez błędów; import JSON/CSV kategorii, zestawów i nakładki odtwarza stan |
| 1.7 | Zestaw jako pełny konkurs (wymaganie „System kategorii" w [Harmonify v6](./Harmonify%20v6.md)): zestaw przechowuje poza kategoriami także pozostałe ustawienia gry (długość odtwarzanego fragmentu, punkty bonusowe itd.). To wartości domyślne, nie blokada — wczytują się do ustawień gry **tylko przy pierwszym wybraniu zestawu**, potem gracz może je nadpisać i zestaw ich ponownie nie nadpisuje. Ustawienia są częścią importu i eksportu JSON zestawu | wybranie zestawu w setupie wypełnia ustawienia gry wartościami z zestawu; zmiana ustawienia przez gracza przetrwa ponowne wejście w setup; eksport → import zestawu zachowuje ustawienia |
| 1.8 | Sprzątanie typów utrzymywanych dla starych gier: `PlaylistBasedCategory`, `ephemeralCategories`, `selectedPlaylistIds`, `source`, pola `Track` nieużywane przez Navidrome; opcjonalności w `LocalGame` istniejące tylko dla gier sprzed v5 (`navidromeTracks ?? {}`, `minDistances ?? []`) | partia od setupu do wyniku; wznowienie gry po przeładowaniu |
| 1.9 | Dokumentacja: `CLAUDE.md` i `architectural_patterns.md` frontu opisują stan bez Spotify i starej biblioteki | — |

---

## Faza 2 — Silnik jako moduł

Reguły leżą dziś w dwóch miejscach (`src/lib/` i `src/pages/local/engine/`), losowość jest ukryta
w `createPool` i `createCategoryPool`, a przygotowanie puli gry (`shuffle` →
`applyValuesLimitations`) siedzi w `LocalSetupView.vue`.

| Krok | Co | Działa: |
|---|---|---|
| 2.1 | Nowy katalog modułu silnika z publicznym barrelem; przeniesienie `categoryPredicate`, `categoryCoverage`, `valuesLimitations`, `minDistance`, `shuffle` i plików `engine/` (`trackPool`, `categoryPool`, `frozenTrackSearch`) razem z testami — bez zmiany kodu | wszystkie testy silnika przechodzą z nowych ścieżek; `@/pages/local/engine` nie istnieje |
| 2.2 | Moduł silnika nie importuje nic spoza siebie poza `zod` i schematami; typy danych, na których pracuje, mają w nim własne schematy albo są importowane jednym kierunkiem (reguła lint `no-restricted-imports` pilnuje Vue, Pinii, Dexie i `@/stores`, `@/services`, `@/db`) | lint pada na próbę importu Vue/Dexie w silniku |
| 2.3 | Losowość jako parametr: `createPool`, `createCategoryPool` i `shuffle` przyjmują źródło losowości; wywołujący podaje `Math.random` | testy losowania są deterministyczne (stałe ziarno), partia gra jak dziś |
| 2.4 | `prepareGamePool(tracks, set, random)` w silniku: tasowanie → `applyValuesLimitations` → pula, zwraca też dane raportu pokrycia; `LocalSetupView` woła tę jedną funkcję | ekran setupu pokazuje te same liczby pokrycia i to samo cięcie; test funkcji w silniku |
| 2.5 | Wymuszenie utworu (cheat) jako funkcja silnika — dziś zdejmowanie utworu ze wszystkich pul jest skopiowane w `playSpecificTrack` | cheat działa jak dziś; logika zdejmowania utworu jest w jednym miejscu |
| 2.6 | Punktacja rundy jako funkcja silnika: `computeResult` z `localGame.ts` (klasyfikacja `full` / `takeover` / `artist` / `none`) | wynik rundy klasyfikowany jak dziś; test w silniku |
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
| 3.3 | Repozytorium wyników (`gameResults`) z eksportem i importem JSON; `home/` i `results/` używają go zamiast `useLocalGameStore` | lista i szczegóły wyników, eksport i import; brak importów `@/pages/local` w `home/` i `results/` |
| 3.4 | Repozytoria kategorii i zestawów — serwis z 1.1 pracuje przez nie | edycja, import i eksport kategorii i zestawów |
| 3.5 | Repozytoria nakładki, pól nakładki i podglądów (`libraryOverlay`, `overlayFields`, `link-preview`) | edycja nakładki, CSV nakładki, podglądy okładek w rundzie |
| 3.6 | Żaden plik poza implementacjami Dexie nie importuje `@/db` (reguła lint) | lint pada na import `@/db` w widoku lub store |

---

## Faza 4 — Wspólna gra

`localGame.ts` (~690 linii) prowadzi naraz cykl gry, kategorie, punktację, drużyny i zapis.
Wspólne komponenty (`PreviewPlayer`, `musicPlayer`, `AudioVisualizer`, `BaseDisplay`,
`VolumeInput`, `Settings`) leżą w `/game`, a `GameListItem` i `GameResultTabs` w `/local`, choć
używają ich inne slice'y.

| Krok | Co | Działa: |
|---|---|---|
| 4.1 | Promocja wspólnych komponentów i store'u `musicPlayer` do `src/` | singleplayer i Home bez importów z `@/pages/game` ani `@/pages/local` poza własnym slice'em |
| 4.2 | Drużyny z `localGame.ts` do osobnego store'u (dodawanie, wyłączanie, tura, przejęcie) | zarządzanie drużynami w trakcie gry jak dziś |
| 4.3 | Cykl gry (fazy rundy: wybór kategorii → gra → odpowiedź → punkty → ranking) jako orkiestrator wołający silnik i repozytorium gier; `localGame.ts` znika | pełna partia w obu trybach, wznowienie po przeładowaniu |
| 4.4 | Podział plików powyżej 300 linii: `LocalGameSettingsForm.vue` (395), `LocalSetupView.vue` (357) i każdy, który przekroczy próg po przeniesieniach | wygląd i zachowanie setupu bez zmian |
| 4.5 | Abstrakcja „gdzie są gracze": interfejs, przez który orkiestrator ogłasza stan rundy i przyjmuje odpowiedzi drużyn; implementacja lokalna (jedno urządzenie, odpowiedzi na głos — puste operacje) | singleplayer gra przez implementację lokalną bez zmian zachowania |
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
| 5.3 | Start gry w pokoju z wspólnego setupu: implementacja „gracze w pokoju" z 4.5; prowadzący ogłasza stan rundy (numer, kategoria, faza — bez tożsamości utworu przed odpowiedzią) | telefony widzą numer rundy, kategorię i fazę zgodnie z ekranem prowadzącego |
| 5.4 | Odpowiedzi: otwarte pole na telefonie (S9b); serwer przyjmuje pierwszą odpowiedź drużyny, kolejne odrzuca; prowadzący widzi odpowiedzi w kolejności nadejścia | dwie drużyny odpowiadają, prowadzący widzi po jednej odpowiedzi na drużynę, w kolejności |
| 5.5 | Punktacja w pokoju (S9c): wszystkie drużyny odpowiadają jednocześnie, bez koła przejęcia; ustawienie procentu punktów kategorii dla drużyn spoza tury (domyślnie 25%), od którego liczy się też próg `takeover` | prowadzący przyznaje punkty z podpowiedzią limitu; ranking u wszystkich |
| 5.6 | Koniec gry: wynik zapisany u prowadzącego, gracze widzą ranking końcowy; wyjście i powrót gracza oraz prowadzącego | partia w pokoju od lobby do wyniku; ponowne dołączenie gracza w trakcie |
| 5.7 | Usunięcie starego przebiegu gry z frontu: widoki `/game` (round, roundResult, result), stare schematy wiadomości, `gameData` i `result` w obecnym kształcie. **Komponenty formatu wyścigowego zostają** (m.in. `SearchInput`, `CircularTimer`, `AutoplayButton`, `PlayerResults`, `PlayedTrack`) jako baza pod opcje gry z S9 — punktację z czasu i odpowiedzi przez podpowiedzi; zależności od usuwanych schematów zastępują ich własne propsy | build bez starego przebiegu gry; komponenty wyścigowe kompilują się bez starych schematów; `CLAUDE.md` frontu opisuje nowy multiplayer |

Wymiana wiadomości z kroków 5.2–5.6 jest projektowana w kroku 5.1 jako jeden kontrakt i zapisana
w tym planie, zanim powstanie kod po którejkolwiek stronie.
