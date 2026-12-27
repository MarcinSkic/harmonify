# Krok 1.6 — zestaw właścicielem kategorii, nowa baza

> Rozpisanie kroków 1.6 i 1.6a z [planu v6](./Harmonify%20v6%20—%20plan%20refaktoru%20i%20scalenia.md). Zatwierdzone 2026-12-26.

Cztery części, robione po kolei. Po każdej: lint, typy, testy jednostkowe i e2e, krótkie wyjaśnienie i pytanie o commit.

## A. Okładki bez danych logowania
- Gra, źródła gry i wynik zapisują `coverArt` (id okładki) zamiast `albumImageUrl` / `imageUrl`. Adres powstaje dopiero przy wyświetlaniu, z bieżącej sesji Navidrome.
- Bez połączenia z Navidrome albo gdy serwer nie zna okładki: ikona zastępcza zamiast błędu.
- Anonimowego linku Navidrome (`/share/img/…`) nie zapisujemy: zawiera adres serwera i przestaje działać, gdy ten adres się zmieni. Skutek: ktoś bez dostępu do Twojego Navidrome zobaczy w pliku wyniku ikonę zamiast okładki. Link przyda się w Fazie 5, opis jest w planie v6.
- Pliki: `db/schemas.ts`, `navidromeTrack.ts`, `localGame.ts`, `NavidromeGameSourcePicker.vue`, `GameResultTabs.vue`, `RoundBreakdownItem.vue`, `TrackDisplayWithCover.vue`, `ScoringForm.vue`.
- Test e2e: eksportowany wynik nie zawiera nazwy użytkownika, tokenu ani adresu serwera, a okładka w historii się wczytuje.

## B. Gra zamraża całe kategorie
- Przy starcie gra kopiuje też nazwę, opis i warunki (`match`) kategorii. `localGame.ts` przestaje czytać `categoriesStore`.
- Test: zmiana albo usunięcie kategorii w trakcie partii niczego w niej nie zmienia, także po przeładowaniu.

## C. Nowa baza, format pliku i edytor
- Baza `harmonify` z jedną wersją schematu. Znikają tabele `categories` i `categorySetMembers`, migracje v1–v9 i ich testy. Starej bazy `harmonifyLibrary` aplikacja nie czyta ani nie kasuje, więc zostaje jako kopia zapasowa.
- Kategorie leżą w `dimensions[].categories`; kolejność wynika z pozycji, a nazwa jest unikalna w zestawie. Zamrożony wymiar gry i wymiar zestawu mają ten sam typ, więc osobne typy pośrednie znikają.
- `ContestService` i `stores/categorySets`: dodawanie, edycja, usuwanie i przesuwanie kategorii wewnątrz zestawu. `stores/categories` znika.
- JSON: plik to tablica pełnych konkursów, z kategoriami w środku. Eksport jednego konkursu z jego karty albo wszystkich naraz. Import podmienia w całości konkurs o tej samej nazwie; błędny wpis jest zgłaszany i pomijany, a nie importowany częściowo.
- Edytor, zmiana względem planu: ekran `/contests/categories` i `CategorySetCategoryPicker` znikają już teraz, a nie w 1.7, bo bez wspólnej listy nie mają czego pokazywać. Istniejące okno edycji kategorii otwiera się z wymiaru zestawu.
- Usunięcie kategorii z zestawu, niepustego wymiaru lub zestawu kasuje kategorie na dobre, więc każde z nich pyta o potwierdzenie.
- Na 1.7 zostają: kopiowanie kategorii z innego zestawu, przenoszenie między wymiarami i dopracowanie ekranu.
- Miejsca na ustawienia z 1.8 nie dodaję na zapas: nowe pole zestawu nie będzie wymagało nowej wersji bazy.
- Testy serwisu, JSON-a i edytora przepisane na nowy kształt, e2e importuje jeden plik konkursu. `CLAUDE.md`, `CHANGELOG.md` i „Stan" planu zaktualizowane.

## D. Przeniesienie Twoich danych (1.6a)
- Jednorazowy skrypt poza repo czyta pliki z `~/Downloads` i zapisuje nowe do `~/Downloads/harmonify-v6/`; oryginałów nie zmienia.
- Konkursy: `categories.json` + `category-sets.json` → 8 plików, po jednym na zestaw. Sprawdziłem: 77 kategorii, każda jest w jakimś zestawie i żadnej nie brakuje. 29 występuje w kilku zestawach, więc dostaną niezależne kopie.
- Historia, dodatek do planu: 4 wyeksportowane wyniki gier → te same wyniki z id okładek zamiast adresów z tokenem. Bez tego po imporcie straciłyby okładki.
- Sprawdzenie: import wszystkich plików w prawdziwej aplikacji i porównanie wymiarów, mnożników, punktów bazowych, limitów i wyników z oryginałami.
