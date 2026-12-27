# Kroki 2.3–2.7: reszta fazy 2

Dla gracza nic się nie zmienia. Osobny commit na każdy krok, na końcu PR do `main`, którego nie scalam. Decyzje oznaczone **(D)** podjąłem bez pytania, do przejrzenia w PR.

## 2.3 Losowość jako parametr
- Typ `RandomSource = () => number`, wynik od 0 (włącznie) do 1 (wyłącznie). Wymagany parametr w `shuffle`, `createPool`, `createCategoryPool`, `combinationCandidates` i `pickFromCategories` **(D: wymagany, bez wartości domyślnej)**. Aplikacja podaje `Math.random`.
- `hasCandidates(state, dimensions, choice)`: czy kombinacja ma jeszcze utwory, bez tasowania. Używa jej `_blockReason`.
- `createPool` korzysta ze wspólnego `shuffle` zamiast własnej kopii.
- Testy dostają generator o stałym ziarnie i sprawdzają konkretny wynik losowania. Lint zabrania `Math.random` w silniku.

## 2.4 Przygotowanie puli
- `prepareGamePool(tracks, limitations, random)`: tasowanie, potem limity wartości, oddaje przyciętą pulę. Woła ją `LocalSetupView`. Raport pokrycia liczy się osobno, więc zmiana liczby rund nie losuje cięcia od nowa.

## 2.4a Start gry w kategorie
- `startCategoryGame(tracks, dimensions, random)`: zamraża wymiary, buduje pule, liczy liczniki początkowe razem z kafelkami „Random”. Konkurs bez grywalnej kombinacji zgłasza błąd jak dziś.

## 2.4b Zagranie kombinacji
- Do silnika przechodzą: kompletność wyboru, powód blokady (`no-tracks`, `limit`), losowanie utworu, zapis zużycia `once` i zwolnienie rundy w pełni w ciemno.
- `playCombination(...)` dostaje potrzebny kawałek gry i oddaje nowy stan albo `null`, gdy wyboru nie da się zagrać **(D)**. Store zostaje z wyborem w toku, nazwami i zapisem.

## 2.5 Wymuszenie utworu
- Zdejmowanie utworu ze wszystkich pul ma jedno miejsce, używane przy losowaniu i przy wymuszeniu (`markTrackPlayed`). Wymuszony utwór nadal omija odstępy, ale liczy się w historii.

## 2.6 Punktacja rundy
- `classifyScore` zastępuje `computeResult`, a `takeoverPoints` jest jedynym miejscem, które zna połowę za przejęcie. Korzysta z niego też `ScoringForm`.
- Próg przejęcia to odtąd zaokrąglona połowa, ta sama, którą wpisuje przycisk „Half”. Dla punktów całkowitych klasyfikacja jest identyczna jak dziś.
- Lista poziomów odpowiedzi (`LocalGuessLevel`) przechodzi do schematów silnika **(D)**. Wiadomości WebSocket bez zmian.

## 2.7 Dwie warstwy testów
- `src/engine/__tests__/api/`: testy publicznego API, importują tylko `index.ts`. Te uruchomimy kiedyś na porcie do Rusta. Każda wystawiona funkcja ma tam test.
- `src/engine/__tests__/unit/`: testy wnętrza. Lint pilnuje podziału.

## Sprawdzenie po każdym kroku
- Lint, typy, testy jednostkowe i e2e, review przed commitem. Istniejące asercje zostają; zmieniają się tylko wywołania.
- `index.ts` przestaje wystawiać to, czego aplikacja już nie woła. Dokumentacja i „Stan” planu v6 na bieżąco. Bez wpisu w `CHANGELOG.md` i bez nowej wersji bazy.
