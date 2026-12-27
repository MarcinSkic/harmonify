# Krok 1.10: dokumentacja frontu po fazie 1

Tylko dokumenty i obrazki, bez zmian w kodzie aplikacji. Jedna część, jeden commit.

## `README.md` (najwięcej pracy)
- Opis: gra „Name that tune” z muzyką z własnego Navidrome, bez Spotify. Sekcja „Notice” o ograniczeniach Spotify znika.
- Funkcje według tego, co działa dziś: gra lokalna na jednym urządzeniu (tryb losowy i kategorie), drużyny, konkursy z wymiarami i ustawieniami, własne pola i fragmenty utworów, historia wyników, kreator okładek.
- Multiplayer: krótka informacja, że pokój da się założyć, ale gry w nim nie da się zacząć, dopóki tryb nie przejdzie na Navidrome.
- Nowa sekcja o uruchomieniu: instalacja, `pnpm dev`, testy, `VITE_WEB_SOCKET_URL`, link do wersji standalone.

## Zrzuty ekranu
- Siedem obecnych pokazuje multiplayer ze Spotify, więc je usuwam (zostają w historii gita).
- Robię nowe z gry lokalnej na zmyślonej bibliotece z testów e2e: konkurs, wybór kategorii, runda, wynik, do tego jeden lub dwa z telefonu.
- Nowe trafiają do `docs/showcase/` zamiast `public/`. Dziś 1,8 MB zrzutów jedzie z każdą zbudowaną aplikacją.
- Z `public/` usuwam też `punctation_function.png`: nic się do niego nie odwołuje.

## `docs/navidrome-setup.md`
- Błąd do poprawy: dokument twierdzi, że import CSV pomija wiersze bez `musicBrainzId`. Kod dopasowuje je po `albumId`, `discNumber`, `track` i `title`, a pomija dopiero bez `albumId` lub `title`.
- Znikają wzmianki o fazach v5 i przenoszeniu arkuszy sprzed fazy 1. Przycisk „Export IDs” dostaje zwykły opis.

## `CLAUDE.md` i `architectural_patterns.md`
- Spotify zostaje tylko tam, gdzie jest naprawdę: w kształcie utworu w wiadomościach WebSocket, z dopiskiem dlaczego.
- Brakujące wpisy: `usePreviewCoverage`, `NavidromeService` i `NavidromeGameSourceService` w tabeli serwisów.
- Znany dług: `localGame.ts` ma 886 linii, nie ok. 650; uzupełniam listę importów między slice'ami i miejsc czytających bazę bezpośrednio.
- Sekcja „Library Annotation Import” dostaje nazwę bez słowa „Library”.

## Czego nie ruszam
- `README.md` w repo standalone (wskazuje „Library → Categories”): opisuje wydaną wersję, poprawimy go przy wydaniu v6.
- Baner i odznaki w README, `CHANGELOG.md`, stare plany v5, odwołania „v5 §…” w kodzie (krok 2.1).

## Sprawdzenie
- Każda podana ścieżka, komenda i nazwa istnieje w repo, a linki i obrazki się otwierają; zrzuty oglądam sam.
- Lint oraz build, w którym `dist/` nie zawiera już starych zrzutów.
- „Stan” planu v6: faza 1 zakończona, następny krok 2.1. Ten plan trafia do repo jako `Harmonify v6 — krok 1.10.md`.
