# Nowy układ okna wyboru kategorii

**Cel:** na desktopie wszystkie grupy obok siebie bez scrollowania, na telefonie jedna grupa naraz z dużymi kafelkami.
Wzór: [makiety](https://claude.ai/artifact/RVGHpT7R1wqbGsMdFDUkSS). Repo `harmonify-frontend`, branch `feat/category-picker-layout`.

**Bez zmian:** `localGame.ts` (poza ewentualnym martwym kodem, pkt 5), silnik, props i emity `CategoryPicker`, `LocalRoundView`. Mnożnik ×1 zostaje widoczny.

## 1. Obliczanie rozmiarów
- Nowy `src/pages/local/round/pickerLayout.ts`: czyste funkcje bez Vue, przeniesione z makiety.
- Wejście: grupy (nazwy, opisy, plakietki, Random), szerokość i wysokość miejsca. Wyjście: kolumny na grupę, wysokość rzędu, czcionka nazwy i opisu, pierścień.
- Desktop: największa czcionka (14–38 px), przy której mieszczą się wszystkie nazwy i opisy; rząd min. 44 px. Gdy się nie da, lista się przewija.
- Telefon: 1 kolumna, rząd 72–92 px, czcionka 20–26 px, najpierw próba nazw w jednej linii.
- Testy `pickerLayout.spec.ts` na zestawach Movies, Movies 4 wymiary, Games, Kaczka (25) i Anime (16).

## 2. Kafelki
- `PickerTileCard`: układ poziomy (pierścień, nazwa z plakietką, opis pod spodem), wybrany wypełniony kolorem `primary`.
- `CategoryCard` i `RandomCategoryCard`: gwiazdka przy każdym mnożniku, także na Random; pełny opis w `title`.
- `CategoryProgressRing`: rozmiar z układu i ciemne tło, czytelne na wybranym kafelku. Mała liczba „przed zawężeniem” znika, zostaje jako szary łuk.
- Zostają: czerwony stan limitu z ikoną, `aria-pressed`, Enter/Spacja, wszystkie `data-testid`.

## 3. `CategoryPicker.vue`
- Pomiar miejsca przez `useElementSize`; telefon = poniżej `Breakpoint.MD` (768 px).
- Nowy `PickerColumns.vue` (desktop): większe odstępy, duży tytuł grupy i pod nim wybór lub „Not picked”.
- Nowy `PickerSteps.vue` (telefon): zakładki z wyborami, po wyborze przejście do następnej pustej grupy, lista wraca na górę. Przewija się tylko lista.
- Jedna grupa: bez nagłówka, zakładek i Play; kliknięcie od razu gra, jak dziś.
- Play mówi, czego brakuje („Pick Dekada”, „Pick 2 more”). Nowy Clear emituje `select` z `null` dla każdej wybranej grupy.
- Drużyny, „Add team” i „Play specific track” zostają w nagłówku, w jednym rzędzie z tytułem, jeśli się zmieszczą.

## 4. Testy i sprawdzenie
- `CategoryPicker.spec.ts`: poprawić asercje tekstu Play i liczby przed zawężeniem; dodać Clear, zakładki, przejście do następnej grupy i jedną grupę na telefonie.
- `pnpm lint:fix`, `pnpm type-check`, `pnpm vitest run`, potem review agentem `vue-code-reviewer`.
- Zrzuty z działającej aplikacji: 1440×900, 1920×1080, 390×844 oraz stany limitu, braku utworów i otwartego „Play specific track”.
- Wpis w `CHANGELOG.md`. Bez pusha i PR, dopóki o to nie poprosisz.

## 5. Martwy kod
- Po implementacji sprawdzić, co przestało być używane, i to usunąć: `MAX_ROWS`, `cols`, `columnWidth`, `containerMaxWidth` w `CategoryPicker`, prop `unfiltered` w `CategoryProgressRing` (jeśli łuk liczony jest inaczej), zbędne propsy kafelków i klasy.
- Sprawdzić też `unfilteredCount` i `narrowed` w `localGame.ts`: usunąć tylko to, czego nie potrzebuje już szary łuk ani nic innego. To jedyny dopuszczalny wyjątek od „bez zmian” w store.
- Przejrzeć nieużywane importy, eksporty i testy starego zachowania oraz odwołanie do `CategoryPicker` w `.claude/docs/scroll_area.md`.
- Po usunięciu ponownie lint, type-check i testy.

## Ustalone
- Mała liczba „przed zawężeniem” znika, wystarczą łuki pierścienia.
- Tabletów nie dopracowujemy: od 768 px kolumny, poniżej widok z telefonu.
