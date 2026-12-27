# Krok 2.2: silnik nie zależy od aplikacji

Działanie gry i dane w bazie się nie zmieniają. Jedna część, jeden commit na `feat/v6-faza-2-silnik`.

## Po co
- Silnik bierze dziś typy z `@/db/schemas`, czyli zna kształt bazy. Po tym kroku jest odwrotnie: baza korzysta z typów silnika, a on nie importuje niczego poza `zod`.

## Do silnika przechodzą (`src/engine/schemas.ts`)
- Kategoria: warunki, `match`, kategoria, wymiar.
- Reguły konkursu: limity wartości z wyjątkami, minimalne odstępy, limit kategorii (`none`, `no-streak`, `once`).
- Stan puli utworów i stan puli kategorii.
- Schematy przenoszę bez zmian, z komentarzami. Walidacja importu konkursów zostaje więc taka sama.

## W bazie zostają (`src/db/schemas.ts`)
- Konkurs, ustawienia gry, gra lokalna, wynik, nakładka i podglądy. Konkurs i gra składają się z elementów silnika, np. `z.array(categoryDimensionSchema)`.

## Dwa typy bazy, z których silnik potrzebuje tylko kawałka
- `RoundResult` w limicie kategorii: funkcja przyjmuje trzy pola, których używa (drużyna, kategorie, pominięte wymiary).
- `FrozenNavidromeTrack` w wyszukiwaniu utworu: funkcja przyjmuje cokolwiek z id, kluczem, tytułem, wykonawcą i albumem, a oddaje ten sam typ, który dostała.

## Importy w aplikacji
- Każdy typ ma jedno miejsce: przeniesione importuje się z `@/engine`, bez kopii w `@/db/schemas`. Zmieni to importy w ok. 30 plikach, głównie na stronach konkursów.

## Reguła lint
- Zamiast listy zakazów lista dozwolonych: plik silnika importuje tylko `zod` i sąsiednie pliki, a test dodatkowo `vitest`. Blokuje to Vue, Pinię, Dexie, `@/stores`, `@/services`, `@/db` i każdą nową zależność, o której byśmy zapomnieli.

## Poprawka przy okazji
- Stan puli utworów wymaga dziś identyfikatorów UUID, a trafiają tam id z Navidrome. Nic tym schematem nie sprawdza danych, więc to nie szkodzi, ale jako opis silnika byłby fałszywy. Zmieniam na zwykły tekst.

## Czego nie ruszam
- Losowość (2.3) i reguły ukryte w `localGame.ts` oraz w ekranie setupu (2.4–2.6). Nowej wersji bazy nie ma.

## Sprawdzenie
- Lint, typy, build, 685 testów jednostkowych i 9 e2e, w tym import i eksport konkursów.
- Próba reguły: import Vue, Dexie, `@/db` i `../lib` w silniku musi zgłosić błąd.
- Porównanie schematów: przeniesione różnią się od dzisiejszych tylko tą jedną poprawką.
- Review, dokumentacja (`CLAUDE.md`, wzorce), „Stan” planu v6 i ten plan w repo jako `Harmonify v6 — krok 2.2.md`. Bez wpisu w `CHANGELOG.md`.
