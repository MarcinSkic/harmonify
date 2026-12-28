# Kroki 4.2–4.7: wspólna gra

> Zatwierdzony 2026-12-28 jako jeden ciąg: commit i push po każdym kroku, PR do `main` na końcu fazy.
> Dalszy ciąg [4.1](./Harmonify%20v6%20—%20krok%204.1.md) w [planie refaktoru](./Harmonify%20v6%20—%20plan%20refaktoru%20i%20scalenia.md). Gałąź `feat/v6-faza-4-wspolna-gra`.

## Decyzje
- Wspólna gra dostaje nazwę `/game`, a stary multiplayer przechodzi na `/room` (zniknie w 5.7).
- Interfejs „gdzie są gracze” (dawne 4.5) powstaje w fazie 5, razem z pierwszym prawdziwym użyciem. Tutaj zmiany fazy rundy idą przez jedno miejsce, do którego da się go podpiąć.
- Próg 300 linii: dzielimy cztery wyraźnie za duże pliki. `NavidromeTrackOverlayDialog.vue` (304) i `CategoryMatchEditor.vue` (302) zostają, chyba że mają naturalne miejsce podziału.
- Zapisane gry się nie zmieniają: tabela `localGames` i typy z `src/db/schemas.ts` zachowują nazwy i kształt.

## Podział store'u gry
Zależności idą w jedną stronę: `currentGame` ← `teams`, `categoryPicker` ← `gameFlow`.
- `currentGame`: trzyma `game` (`LocalGame | null`) i `persist()`. Zero reguł.
- `teams`: `currentTeam`, `sortedTeams`, `addTeam`, `toggleTeamDisabled`, `setCurrentTeam`, `setTakeoverTeam`, następna drużyna z turą.
- `categoryPicker`: wybór w toku, `pickerDimensions`, stawka, powód blokady, `selectInDimension`, `clearSelection` oraz stan gry widziany przez reguły wyboru. Tu mieszkają typy `Picker…`.
- `gameFlow`: orkiestrator. Tworzenie, wznowienie i czyszczenie gry, fazy rundy, bieżący utwór, punkty, koniec gry. Woła silnik i `gameRepository`.

## 4.2 Drużyny
- Powstają `stores/currentGame.ts` i `stores/teams.ts`; `localGame.ts` z nich korzysta i przestaje wystawiać to, co przeszło.
- Widoki biorą drużyny ze store'u `teams`. Testy drużyn: osobny plik, brakujące przypadki dopisane.

## 4.2a Wybór kategorii
- Powstaje `stores/categoryPicker.ts`; `pickerTiles.ts` i komponenty pickera biorą typy stamtąd.
- Testy pickera przechodzą z `localGame.spec.ts` z tymi samymi asercjami.

## 4.3 Przebieg gry
- Reszta `localGame.ts` staje się `stores/gameFlow.ts`; `localGame.ts` znika.
- Budowa `RoundResult` i `GameResult` to czyste funkcje obok store'u, z testami.
- Zmiana fazy rundy (`roundPhase`) razem z zapisem idzie przez jedną funkcję.
- Działa: pełna partia w obu trybach, wznowienie po przeładowaniu.

## 4.3a Wejście do gry i wyjście z niej
Każdy przypadek najpierw jako test, który nie przechodzi.
1. Wyjście z setupu w trakcie startu nie tworzy gry i nie przenosi do rundy.
2. Adres rundy i wyniku zawsze pokazuje swoją grę, także po skoku między grami w historii przeglądarki.
3. Setup nie trzyma gry, z której się wyszło, więc nagłówek jej nie pokazuje. Gra zostaje zapisana i da się ją wznowić z Home.

## 4.4 Duże pliki
- `LocalSetupView.vue`: przygotowanie puli (pobranie, limity, odświeżenie po ponownym logowaniu) do composable w `setup/`.
- `contest.ts`, `categoryPool.ts`, `ValueLimitationEditDialog.vue`: podział tam, gdzie są osobne tematy. Publiczne API `ContestService` i `@/engine` bez zmian.
- Wygląd i zachowanie bez zmian.

## 4.6 Nazwy
- Najpierw `src/pages/game/` → `src/pages/room/`, ścieżka `/room/:id…`, nazwy tras `roomSetup`, `roomRound`, `roomRoundResult`, `roomResult`. Adres WebSocket `/game/{pokój}` to kontrakt z `harmonify-api` i zostaje.
- Potem `src/pages/local/` → `src/pages/game/`, ścieżki `/game/setup`, `/game/:id/round`, `/game/:id/result`, nazwy tras `gameSetup`, `gameRound`, `gameResult`. Pliki i komponenty tracą przedrostek `Local`, gdy nowa nazwa jest jednoznaczna.
- Bez przekierowań ze starych adresów. Napisy w aplikacji bez zmian.

## 4.7 Dokumentacja
- `CLAUDE.md`, `architectural_patterns.md` (store'y gry i orkiestrator zamiast „Known debt” o `/local`), `code_review.md`, `scroll_area.md`.
- Plan refaktoru: stan, 4.5 przeniesione do kroków fazy 5.
- `CHANGELOG.md`: krótko tylko to, co widać: poprawki z 4.3a i nowe adresy.

## Sprawdzenie po każdym kroku
Lint, type-check, testy jednostkowe i e2e na Node 26, przegląd agentem `vue-code-reviewer`, potem commit.
