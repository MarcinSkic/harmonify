# Harmonify v6: decyzja o silniku gry i plan scalenia singleplayera z multiplayerem

## Cel rozmowy

1. Podjąć decyzję, gdzie i w jakim języku żyje wspólny silnik gry.
2. Na tej podstawie rozpisać plan refaktoru, który scala singleplayer (`/local`) z multiplayerem (`/game`).

Okno prezentera ([#65](https://github.com/MarcinSkic/harmonify/issues/65)) nie wchodzi w zakres tej rozmowy. Nie uwzględniaj go w decyzji ani w planie.

## Kontekst

### Repozytoria
- `harmonify-standalone`: orkiestrator buildów i mini serwer ASP.NET Core (.NET 10). Mini serwer robi dwie rzeczy: serwuje wbudowany frontend i proxuje `/api/linkPreview`.
- `harmonify-frontend`: Vue 3 + TS + Pinia. Zawiera slice'y `/local` (singleplayer, Navidrome, kategorie) i `/game` (multiplayer, Spotify, WebSocket).
- `harmonify-api` (https://github.com/MarcinSkic/harmonify-api): backend multiplayera w C#, prowadzi grę przez WebSocket. Nie ma go w workspace. Jeśli trzeba, sklonuj go obok, a o jego budowie wnioskuj z kodu, nie z założeń.

### Stan po v5 (wszystkie fazy 0–6 zmergowane)
- Singleplayer działa w całości w przeglądarce. Muzyka i metadane idą na żywo z Navidrome. Nakładka, kategorie i stan gry żyją w IndexedDB. Pula kandydatów jest zamrażana per gra.
- Reguły silnika są czystymi funkcjami TS bez Vue i Dexie, opisanymi testami: predykaty kategorii, pokrycie, deduplikacja `valuesLimitations`, minimalna odległość i wybór kandydata w rundzie. Leżą w `src/lib/` (`categoryPredicate`, `categoryCoverage`, `valuesLimitations`) i w `src/pages/local/engine/`. Te testy są wykonywalną specyfikacją dla każdej przyszłej implementacji silnika.
- Multiplayer (`/game` + Spotify) jest zamrożony od v5.

### Nowa decyzja wejściowa
Wersja standalone ma działać jako **Tauri**. Do rozstrzygnięcia:
- **A.** Wspólny silnik zostaje w C#, a Tauri go osadza i wykonuje. Rozpatrz konkretne warianty, np. sidecar z self-contained .NET, NativeAOT + FFI albo inne, jeśli znajdziesz lepsze.
- **B.** Przepisujemy `harmonify-api` na Rusta i wydzielamy silnik jako crate współdzielony przez Tauri i serwer.
- Wariant „silnik zostaje w TS” rozważ tylko jako punkt odniesienia. Odrzuć go albo utrzymaj, z uzasadnieniem.

Przy porównaniu uwzględnij co najmniej:
- rozmiar binarki;
- build na Linux i Windows (dziś `build-linux.sh` / `build-windows.sh`);
- koszt przepisania kontra koszt utrzymania dwóch języków;
- dostęp do Navidrome z webview Tauri (CORS, mixed content);
- czy singleplayer ma działać offline / bez serwera;
- przeniesienie stanu z IndexedDB;
- jak testy silnika z v5 przechodzą na nową implementację.

### Następca mini serwera i `/api/linkPreview`
Mini serwer znika razem z przejściem na Tauri. Backend Tauri nie podlega CORS, więc sam może pobierać obrazki podglądów zamiast proxy. Do zbadania jest zgodność z wersją hostowaną, w której ten sam request obsługuje funkcja serverless w `harmonify-frontend/api/linkPreview/`. Pytanie brzmi: czy w kodzie frontu da się napisać jeden uniwersalny request, czy potrzebne jest rozgałęzienie zależne od środowiska (Tauri czy web)? Sprawdź, gdzie front woła dziś `/api/linkPreview` (podsystem `linkPreviews`). Przedstaw warianty z rekomendacją, np. wspólny interfejs z dwiema implementacjami albo jeden URL obsługiwany po obu stronach. Pamiętaj, że kontrakt obu implementacji ma pozostać jeden: ścieżka, parametry i zachowanie przy błędach.

### Materiały do przeczytania przed decyzją
- `harmonify-frontend/.claude/.plans/Harmonify v6.md`, zwłaszcza sekcje „Silnik gry — gdzie żyje logika”, „Scalenie singleplayer i multiplayer”, „Refaktoryzacja kodu” i „System kategorii”.
- `harmonify-frontend/.claude/.plans/Harmonify v5 — plan implementacji.md`, zwłaszcza §2.1 (proxy `linkPreview`), §3 (model danych) i §5.1 (po co czyste funkcje i testy).
- `harmonify-frontend/CLAUDE.md` i `.claude/docs/architectural_patterns.md`.
- Kod `harmonify-api`.

## Jak pracujemy

- Chcę odzyskać znajomość kodu tego projektu, więc **wszystko idzie małymi krokami, a decyzje podejmuję ja**. Przy każdym rozwidleniu przedstaw opcje i rekomendację, potem czekaj na moją odpowiedź.
- Ty piszesz kod i commitujesz, ale **tylko na moje wyraźne polecenie**. Nie commituj, nie pushuj i nie otwieraj PR-ów z własnej inicjatywy.
- Każdy krok refaktoru ma być na tyle mały, żebym mógł go przeczytać i zrozumieć przed następnym. Po każdym kroku krótko wyjaśnij, co się zmieniło i dlaczego.
- Plan v6 traktuje scalenie jako świeży start. Kod-most między trybami i stare migracje IndexedDB usuwamy, zamiast ich podtrzymywać.
- Slice `/local` był pisany na szybko i nie jest wzorcem. Konwencje czytaj ze `stores/`, `services/`, `library/` i `game/`. `engine/` to wyjątek.

## Oczekiwane produkty, w tej kolejności

1. **Rekomendacja w sprawie silnika**: porównanie wariantów, ryzyka i to, czego nie wiemy i co trzeba sprawdzić prototypem. Zatrzymaj się tu na moją decyzję.
2. Po decyzji: dokument decyzji w `harmonify-frontend/.claude/.plans/` w stylu istniejących planów (po polsku, tylko podjęte decyzje i ich uzasadnienia).
3. **Plan refaktoru** w tym samym katalogu: fazy o wartości biznesowej, każda rozbita na małe kroki z kryterium „po tym kroku działa X”. Plan pokazuje stan aktualny, więc wycięty zakres znika z planu, a nie zostaje przekreślony.

Zacznij od przeczytania materiałów, potem zadaj mi pytania, bez których rekomendacja byłaby zgadywaniem.
