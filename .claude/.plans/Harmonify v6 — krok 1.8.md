# Krok 1.8: ustawienia gry w konkursie

Projekt: https://claude.ai/artifact/YRzZWV1QAVJgAQuBnkRjsp (panel „Game settings” na planszach 2 i 2b, nowa plansza „5. Game setup”).
Trzy części po kolei. Po każdej: lint, typy, testy jednostkowe i e2e, krótkie wyjaśnienie i pytanie o commit.

## Zasada działania
- Konkurs przechowuje domyślne ustawienia gry. Pierwsze wybranie go przed grą wpisuje je do formularza.
- To, co zmienisz przed grą, aplikacja zapamiętuje dla tego konkursu w tej przeglądarce. Po powrocie do ekranu, przeładowaniu albo przełączeniu na inny konkurs i z powrotem Twoje zmiany wracają.
- Zapamiętane są tylko zmienione pola. Jeśli potem poprawisz w edytorze inne ustawienie konkursu, nowa wartość pojawi się w formularzu, a Twoje zmiany zostaną.
- „Reset to contest defaults” kasuje zapamiętane zmiany.

## A. Dane
- Do konkursu trafia 9 ustawień: liczba rund (także bez limitu), długość fragmentu, limit kategorii, miejsce startu utworu, zakres losowego startu, nadpisywanie zakresu utworu, punkty bonusowe, czas tabeli wyników, pokazywanie kategorii utworu.
- Nie trafiają: tryb gry i `standardPoints` (tylko tryb losowy) oraz „Host sees answer” i „Save game results”, bo to wybór prowadzącego, a nie cecha konkursu.
- Nowe pole `Contest.settings` zawiera tylko wartości inne niż domyślne aplikacji; brak pola znaczy wartość domyślną. Dzięki temu nie potrzeba nowej wersji bazy ani ponownego importu, a obecne pliki nadal działają.
- Domyślne wartości aplikacji trafiają w jedno miejsce; dziś są wpisane na stałe w `LocalSetupView.vue`.
- Eksport i import JSON obejmuje `settings`, z kontrolą zakresów (np. fragment 1–30 s). Błędna wartość odrzuca cały konkurs z komunikatem, jak dotąd. Duplikat konkursu dostaje też jego ustawienia.

## B. Panel „Game settings” na stronie konkursu
- Stoi pod wymiarami, nad limitami. Każda zmiana zapisuje się od razu, tak jak punkty bazowe; wyczyszczone pole wraca do poprzedniej wartości.
- Pola wydzielam z `LocalGameSettingsForm.vue` do wspólnego komponentu, żeby edytor i ekran przed grą używały tych samych kontrolek. Wygląd i ikony kontrolek zostają jak dziś; licznik „/ N tracks” i ostrzeżenia o puli są tylko przed grą.

## C. Ekran przed grą
- Tryb gry i wybór konkursu przechodzą na górę formularza, bo od nich zależy reszta pól. Dziś konkurs jest w środku.
- Pod wyborem konkursu: „Settings from this contest” albo „2 settings changed” z przyciskiem resetu. Zmienione pola mają żółtą kropkę przy nazwie i opis dla czytników ekranu.
- Zmiany zapisują się w `localStorage` pod id konkursu, tylko w trybie kategorii. Usunięcie konkursu usuwa też jego zapamiętane zmiany. Uszkodzony wpis jest pomijany.
- Tryb losowy ma własne wartości: przełączenie na „Random” wraca do ustawień sprzed wybrania konkursu, więc konkurs ich nie zmienia.
- Trwająca gra ma własną kopię ustawień, więc nic jej nie zmienia.

## Testy i domknięcie
- Jednostkowe: wyliczanie ustawień (aplikacja, konkurs, zmiany gracza), eksport i import, plik bez `settings`, reset, usunięcie konkursu.
- E2e: ustawienie wartości w edytorze, wybranie konkursu, zmiana pola, powrót do ekranu i przeładowanie, przełączenie konkursów, reset, start gry z właściwymi wartościami. Zrzuty przy 390 i 1280 px.
- `CHANGELOG.md`, `CLAUDE.md`, `.claude/docs`, „Stan” planu v6 i ten plan w repo jako `Harmonify v6 — krok 1.8.md`.

## Do potwierdzenia
- Liczba rund w konkursie: polecam zostawić ją na liście, choć sensowna wartość zależy też od wybranej playlisty.
