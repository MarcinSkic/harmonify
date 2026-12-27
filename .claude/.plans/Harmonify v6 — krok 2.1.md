# Krok 2.1: silnik gry w jednym katalogu

Samo przeniesienie: reguły działają tak samo, zmieniają się miejsca plików i importy. Jedna część, jeden commit.

## Po co
- Reguły gry leżą dziś w `src/lib/` i w `src/pages/local/engine/`, wymieszane z resztą kodu. Multiplayer i późniejszy port do Rusta potrzebują ich jako osobnego modułu.

## Nowy katalog `src/engine/`
- Z `src/lib/`: `categoryPredicate`, `categoryCoverage`, `valuesLimitations`, `minDistance`, `shuffle`.
- Z `src/pages/local/engine/`: `trackPool`, `categoryPool`, `categoryLimits`, `frozenTrackSearch`.
- Testy idą razem z plikami do `src/engine/__tests__/`. Przenoszę przez `git mv`, żeby historia plików została.
- `index.ts` wystawia tylko to, czego używa reszta aplikacji. Szczegóły takie jak `foldCase` i `isBlank` zostają w środku. `shuffle` jest na razie wystawione, bo do kroku 2.4 używa go ekran setupu.

## Zasada importów
- Aplikacja importuje wyłącznie z `@/engine`, nigdy z pliku w środku. Pliki silnika między sobą używają ścieżek względnych.
- Pilnuje tego od razu reguła lint. Zakaz importowania Vue, Pinii i Dexie w silniku dochodzi w 2.2, zgodnie z planem.

## Co zostaje po stronie gry
- `navidromeTrack.ts` nie jest regułą, bo pyta Navidrome o adres strumienia. Przechodzi z testem do `src/pages/local/`, obok store'u, a `src/pages/local/engine/` znika.

## Porządki przy okazji
- `formatMatch` w `categoryPredicate` znika: nikt go nie używa, także testy.
- Odwołania „main plan §…” i „v5 §…” w `src/` znikają. Tam, gdzie zdanie bez nich traci sens, wpisuję sam powód. Opisy reguł są specyfikacją dla portu, więc ich treść się nie zmienia.
- `CLAUDE.md`, `architectural_patterns.md` i `code_review.md` wskazują nowe miejsce.

## Czego nie ruszam
- Losowość, funkcje ukryte w `localGame.ts` i w ekranie setupu: kroki 2.3–2.6.
- Typy silnika dalej pochodzą z `@/db/schemas`; rozstrzyga to krok 2.2.
- `categoryPool.ts` ma prawie 400 linii, podział jest zaplanowany w 4.4.

## Sprawdzenie
- Lint, typy, build, testy jednostkowe i e2e. Liczba testów ma zostać ta sama: 685 i 9.
- Porównanie z poprzednią wersją: w przeniesionych plikach różnią się tylko importy, komentarze i usunięty `formatMatch`.
- Próba reguły lint: import z wnętrza silnika musi zgłosić błąd.
- Review kodu, potem „Stan” planu v6 i ten plan w repo jako `Harmonify v6 — krok 2.1.md`. Bez wpisu w `CHANGELOG.md`.
