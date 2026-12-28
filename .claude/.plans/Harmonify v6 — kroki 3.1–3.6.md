# Kroki 3.1–3.6: warstwa danych

> Zatwierdzony 2026-12-27, cała faza na raz. Start implementacji: 2026-12-28, na polecenie.

Zapis stanu idzie przez interfejsy repozytoriów, które nie zakładają Dexie. Dla gracza nic się nie zmienia, poza dwiema poprawkami: w 3.5 (na końcu) i spóźnionego wczytania gry (3.2). Bez nowej wersji bazy i bez zmian w `src/engine/`. Gałąź `feat/v6-faza-3-dane` jest założona od aktualnego `main`; lint, typy i 823 testy na niej przechodzą, e2e jeszcze nie uruchamiałem.

## Rozstrzygnięcia

**1. Kształt interfejsu: osobne repozytorium na tabelę, z metodami nazwanymi po potrzebie.**
- Odczyt i zapis to `Promise`. Żadnych `where`, `Table` ani obiektu transakcji na zewnątrz.
- Repozytorium tylko przechowuje. Reguły (unikalne nazwy, wartości domyślne, kolejka pobierania) zostają wyżej, żeby implementacja SQLite ich nie powtarzała.
- Odrzucone: jedno ogólne `Repository<T>` (i tak potrzebuje wyjątków dla każdej tabeli).

**2. Subskrypcja: obserwuje się wynik konkretnego odczytu.**
- `type LiveQuery<T> = (next: (value: T) => void) => () => void`: woła `next` z pierwszym wynikiem i po każdej zmianie, zwraca funkcję kończącą. Po zakończeniu `next` już nie przychodzi.
- Dexie robi to przez `liveQuery`, SQLite ponowi odczyt po własnym powiadomieniu.
- `useLiveQuery(source, defaultValue, deps?)`, gdzie `source: () => LiveQuery<T> | null`; `null` oznacza „nie ma czego czytać”, zostaje wartość domyślna.
- Odrzucone: sygnał „tabela się zmieniła”. Prostszy, ale każda pobrana okładka odświeżałaby wszystkie widoczne podglądy.

**3. Miejsce: nowy katalog `src/repositories/`.**
- `types.ts`: interfejsy i `LiveQuery`. `dexie/`: implementacje, plik na repozytorium. `index.ts`: jedyne miejsce, które wybiera implementację i wystawia gotowe `contestRepository`, `gameRepository` itd.
- `src/db/` zostaje: definicja bazy Dexie i `schemas.ts` (importowane w kilkudziesięciu plikach, przenoszenie nic nie daje).

**4. Serwisy zostają nad repozytoriami.**
- `ContestService`, `LibraryOverlayService` i `LinkPreviewService` zachowują nazwy i sygnatury, wymieniają tylko `db` na repozytorium. Dochodzą im funkcje `observe…`.
- Nowy `GameResultService`, bo wyniki mają import i eksport JSON. Gry nie mają reguł zapisu, więc bez serwisu.
- Zasada: jest serwis, to widok i store wołają serwis; nie ma go, wołają repozytorium.

**5. Niepodzielne operacje: jedna metoda repozytorium to jedna całość.**
- `contestRepository.change(plan)`: `plan` to synchroniczna funkcja, która dostaje wszystkie zapisane konkursy i zwraca te do zapisania. Odczyt i zapis są jedną całością; wyjątek niczego nie zapisuje. Pokrywa edycję, unikalność nazw, kopiowanie między konkursami, duplikat i import kilku konkursów.
- Import wyników: `saveAll(results)`, wszystko albo nic. Przeniesienie nakładek na nowy klucz: `move(moves)`, tak samo.
- Odrzucone: `transaction(async () => …)`. Wymaga trzymania otwartej transakcji między wywołaniami, co w SQLite przez Tauri byłoby kruche. Transakcji obejmującej kilka tabel dziś nie ma i nie jest potrzebna.

**6. Testy: dalej prawdziwe Dexie na `fake-indexeddb`.**
- Istniejące testy nadal przygotowują i sprawdzają dane przez `db`.
- Awarię zapisu udaje `vi.spyOn(contestRepository, 'change')`. Trzy testy podmieniają dziś `db.contests.update`: zmienia się w nich tylko ta linia, asercje zostają.
- Każde repozytorium dostaje test kontraktu jako funkcję przyjmującą implementację. Dziś uruchamia go Dexie, później ten sam zestaw SQLite.
- Bez drugiej implementacji w pamięci: byłaby kodem do utrzymania tylko dla testów.

## Kroki (każdy to osobny commit)

**3.1 Subskrypcja**
- Powstają `types.ts` z `LiveQuery`, `dexie/liveQuery.ts` (owija `liveQuery`) i nowy `useLiveQuery` bez importu Dexie.
- Przechodzą na niego: `stores/contests.ts`, `stores/overlayFields.ts`, `ContestView.vue`, `useLinkPreview.ts`, `usePreviewCoverage.ts`. Dwa ostatnie przestają czytać `db`. `ContestView` nadal dostaje odpowiedź razem z `id`, którego dotyczy.
- Testy `useLiveQuery` (dziś ich nie ma): zmiana `deps`, `null`, sprzątanie, źródło bez Dexie.

**3.2 Gry**
- `gameRepository`: `get`, `save`, `delete`, `getUnfinished` (od najnowszej), `each`.
- Przechodzą: `localGame.ts` (`_persist`, `resumeGame`), `beforeLocalGameEnter` i `HomeView.vue` (lista i usuwanie). Z `localGame.ts` znika `findAllUnfinishedGames`.
- `HomeView` usuwa grę przez `gameRepository.delete` i nie importuje `useLocalGameStore`. W samym 3.2 `deleteGame` zostało w store, bo spóźnione `resumeGame` potrafiło ustawić grę już po wyjściu na Home. Naprawione na końcu fazy: `resumeGame` wyprzedzone przez `clearGame`, nową grę lub nowsze `resumeGame` nie rusza store'u i zwraca `'superseded'`, a widoki rundy i wyniku wznawiają grę z adresu, także gdy store trzyma inną (`useRouteGame`).
- Zdejmowanie reaktywności Vue przed zapisem zostaje w store: repozytorium przyjmuje zwykłe dane.

**3.3 Wyniki**
- `gameResultRepository`: `getAll` (od najnowszego), `get`, `save`, `saveAll`, `delete`, `each`.
- `GameResultService` przejmuje z `localGame.ts` cały CRUD z importem i eksportem; `finishGame` zapisuje przez niego.
- `GameResultsView` i `GameResultDetailView` tracą `useLocalGameStore`; szczegóły czytają jeden wynik zamiast całej listy.
- `GameListItem` i `GameResultTabs` nadal są importowane z `/local`: ich przeniesienie to krok 4.1. Kryterium 3.3 w planie v6 zawężam więc do store'u.

**3.4 Konkursy**
- `contestRepository`: `get`, `getAll` (po nazwie), `change`, `delete`, `observe`, `observeAll`. `ContestService` w całości na nim.
- Najbardziej ryzykowny krok. `update` w Dexie usuwa pole ustawione na `undefined`, a zapis całego rekordu je zostawia, więc puste `settings` trzeba usuwać jawnie. Edycja nieistniejącego konkursu ma nadal zachowywać się jak dziś.
- Porównanie: losowe ciągi operacji na starym i nowym serwisie, także równoległe i kończące się błędem; ta sama zawartość bazy i te same komunikaty.

**3.5 Nakładka, jej pola i podglądy**
- `trackOverlayRepository`: `get`, `getMany`, `getAll`, `change(key, plan)`, `move`, `each`.
- `overlayFieldRepository`: `get`, `getAll`, `save`, `delete`, `observeAll`.
- `linkPreviewRepository`: `get`, `getByStatus`, `getUrls`, `save`, `update`, `delete`, `observe`, `observeUrlsByStatus`. Listy adresów nie wczytują obrazków, a `update` skasowanego rekordu go nie odtwarza, jak dziś.
- Kolejka pobierania i `/api/linkPreview` bez zmian. Porównanie: `startupSync` i kolejka na tej samej bazie, przed i po.

**3.6 Lint i dokumentacja**
- `@/db` (poza `@/db/schemas`), `dexie` i `@/repositories/dexie` wolno importować tylko w `src/db/`, `src/repositories/` i testach. Reguła łączy się z istniejącą ochroną silnika, bo druga nadpisałaby pierwszą. Próbny import w widoku i w store ma ją zapalić.
- Aktualizacja `CLAUDE.md`, `architectural_patterns.md` (także „Known debt”), `code_review.md` i „Stanu” planu v6.

## Wykonanie
- Po zatwierdzeniu plan trafia do `.claude/.plans/Harmonify v6 — kroki 3.1–3.6.md`, do commita kroku 3.1.
- Każdy krok: implementer, review, moje sprawdzenia (lint, typy i testy równolegle, potem `pnpm test:e2e`), commit, krótkie wyjaśnienie. Skrypty porównawcze nie trafiają do repo.
- **Zgoda obejmuje commity wszystkich kroków, push i PR do `main`.** Scala użytkownik.

## Issue #60: po fazie 3, przed fazą 4
- #60 zmienia `ScoringForm`, `submitScores` i punktację w silniku. Faza 3 żadnego z nich nie rusza, a rodzaj odpowiedzi ma już pole w zapisanym wyniku, więc kolejność nie zmienia repozytoriów.
- Po fazie 3, bo #60 celowo zmienia działanie i ma otwarte pytania, a tu porównuję stare z nowym. Przed fazą 4, bo ona dzieli `localGame.ts`.
- Koszt czekania: wyniki zapisane do tego czasu zachowają błędne podpisy. Jeśli grasz teraz z wysokim bonusem, lepiej zrobić #60 najpierw.

## Poprawka w 3.5: gubione pola własne nakładki
Zapis kilku pól własnych naraz gubi zmiany: `NavidromeTrackOverlayDialog` zapisuje je równolegle, a każdy zapis nadpisuje cały rekord. Potwierdziłem testem na `LibraryOverlayService`: z dwóch nowych pól zostało jedno. Import CSV zapisuje po kolei, więc go to nie dotyczy.
- Decyzja (wariant A): poprawiamy w 3.5. Niepodzielne `change(key, plan)` usuwa błąd samo; dochodzi test. Druga zmiana działania w tej fazie to naprawa spóźnionego `resumeGame` (3.2).
