# Krok 1.7: ekran konkursów i edytor

Według zatwierdzonego projektu: https://claude.ai/artifact/YRzZWV1QAVJgAQuBnkRjsp
Cztery części po kolei. Po każdej: lint, typy, testy jednostkowe i e2e, krótkie wyjaśnienie i commit.

## A. „Contest” zamiast „category set” i operacje na danych
- Nowe słownictwo wszędzie, gdzie widzi je użytkownik: ekran konkursów, okna, komunikaty (także błędy z `services/contest.ts` i `lib/contestJson.ts`), wybór konkursu przed grą i raport pokrycia. Plik z „Export all” nazywa się `contests.json`.
- Ta sama nazwa w bazie i kodzie: tabela `categorySets` → `contests`, typ `CategorySet` → `Contest`, store `useContestsStore`, funkcje serwisu i pliki komponentów tak samo. Po tej części w `src/` i `e2e/` nie zostaje żadne „category set”.
- Baza dostaje wersję 2: nowa pusta tabela `contests`, stara usunięta, bez przenoszenia danych (S10). Historia gier, nakładka i połączenie z Navidrome zostają. Po aktualizacji trzeba tylko ponownie zaimportować 8 plików `contest-*.json` z `~/Downloads/harmonify-v6/`; zmiany zrobione w konkursach po imporcie wyeksportuj wcześniej.
- `moveCategory(contestId, categoryId, dimensionId, index)` zastępuje przesuwanie góra/dół i działa też między wymiarami.
- `copyCategories(contestId, dimensionId, źródło, ids)`: kopie z nowymi id, wszystkie albo żadna, w jednej transakcji. Nazwa zajęta w konkursie docelowym to błąd.
- `duplicateContest(id)`: niezależna kopia całego konkursu (wymiary, kategorie, punkty bazowe, limity, odstępy) z nowymi id. Nazwa to „<nazwa> (copy)”, a gdy jest zajęta, „(copy 2)” i dalej.
- Zapis z okna edycji zmienia treść kategorii i jej wymiar w jednej transakcji.

## B. Lista konkursów (`/contests`)
- Siatka kart: nazwa, liczba kategorii i wymiarów, wymiary z licznikami, punkty bazowe, limity. Konkurs z jednym wymiarem pokazuje zamiast jego nazwy początek listy kategorii.
- Cała karta jest linkiem do strony konkursu. Menu „⋮”: zmiana nazwy, duplikowanie, eksport, usunięcie z potwierdzeniem. Nowy komponent `ui/dropdown-menu` na bazie `reka-ui`, które już jest w projekcie.
- Utworzenie konkursu od razu otwiera jego stronę. Duplikat też się otwiera, żeby od razu zmienić mu nazwę i kategorie.

## C. Strona konkursu (`/contests/:id`)
- Nagłówek: powrót do listy, zmiana nazwy, punkty bazowe, duplikowanie, eksport, usunięcie (wraca do listy). Nieistniejące id pokazuje „Contest not found” z linkiem do listy, bez mignięcia tym komunikatem podczas wczytywania.
- Sekcja na każdy wymiar: nazwa, licznik, „Optional”, „Random ×”, usunięcie. Przy jedynym wymiarze nie ma nazwy ani usuwania, tak jak dziś.
- Kafelek: nazwa, warunek i mnożnik (żółty, gdy inny niż ×1). Kliknięcie otwiera edycję. Nowa funkcja `describeMatch` opisuje warunki; przy „Match any” łączy je słowem „or”, a długi opis jest skracany do dwóch linii.
- Przeciąganie wewnątrz wymiaru i między wymiarami, także do pustego, ze znacznikiem miejsca upuszczenia. Używam mechanizmu przeglądarki, bez nowej biblioteki. Nie działa on pewnie na ekranach dotykowych, więc na telefonie służy do tego menu „⋮”: wcześniej, później, do innego wymiaru, usuń.
- Okno edycji dostaje pole „Dimension” (gdy wymiarów jest więcej niż jeden). Limity i minimalny odstęp przechodzą na dół strony, ich okna działają bez zmian.

## D. Kopiowanie z innego konkursu i domknięcie
- Okno „Copy from contest” przy wymiarze: wybór konkursu, lista z podziałem na wymiary, zajęte nazwy zablokowane z dopiskiem. Przycisk jest nieaktywny, gdy nie ma innego konkursu.
- Znikają resztki starego ekranu (rozwijana karta i lista kategorii ze strzałkami); ich testy przechodzą na nowe komponenty.
- Testy: przenoszenie, kopiowanie i duplikowanie w serwisie (zmiana kopii nie rusza oryginału), `describeMatch`, menu kafelka, okno kopiowania.
- E2e: zbudowanie konkursu od zera w interfejsie, przeciągnięcie kategorii do innego wymiaru, kopiowanie i start gry na tym konkursie. Zrzuty przy 390 i 1280 px porównane z projektem.
- `CHANGELOG.md`, `CLAUDE.md`, `.claude/docs` i „Stan” planu v6. Ten plan trafi do repo jako `.claude/.plans/Harmonify v6 — krok 1.7.md`.

## Poza zakresem
- Format pliku konkursu się nie zmienia, więc obecne pliki i eksporty nadal się importują.
- Nie dodaję zmiany kolejności wymiarów. Nie było jej w projekcie.
