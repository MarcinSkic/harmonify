# Krok 1.9: sprzątanie po starych grach

Samo sprzątanie: w aplikacji nic nie powinno się zmienić. Jedna część, jeden commit.

## Dlaczego to bezpieczne
- Baza `harmonify` powstała w kroku 1.6 i starych gier do niej nie przenosiliśmy. Kod z 1.6 zapisywał już w każdej grze wszystkie pola, które stają się wymagane.
- Nie potrzeba nowej wersji bazy ani ponownego importu. Rozpoczęte gry da się dokończyć; zbędnych pól w zapisanych wierszach nikt nie czyta.

## Co znika
- `PlaylistBasedCategory` i `ephemeralCategories`: nic ich już nie używa.
- `selectedPlaylistIds` (zawsze puste) i `source` (zawsze `navidrome`).
- Ustawienia `generatePlaylistCategories` i `generatedCategoryPoints`: nie mają kontrolek ani działania.
- W `localGame.ts` i `link-preview.ts`: zabezpieczenia typu `navidromeTracks ?? {}`, `fields ?? {}`, `minDistances ?? []`, `rounds ?? []`, `initialCounts[…] ?? count`.
- Komentarze o grach sprzed migracji, o starej bibliotece i o fazach v5, także w `architectural_patterns.md`.

## Co staje się wymagane w typach
- W grze: `navidromeTracks`, `navidromeSources`, `minDistances`.
- Domyślne wartości w schematach gry i jej ustawień znikają. Nie działają przy odczycie z bazy, a część różni się od prawdziwych (np. start „od początku” zamiast „losowo”). Testy, które z nich korzystały, wezmą wartości z `gameSettings.ts`.

## Dokładam do pierwotnego zakresu
- `trackSourceId` w zapisanej rundzie: zawsze równe `trackId` i nigdzie nie czytane. Stare pliki wyników nadal się zaimportują.
- `findUnfinishedGame` i `isGameInProgress` w store gry: nikt ich nie woła.

## Czego nie ruszam
- `dimensions`, `basePoints` i `categoryPoolState` w grze zostają opcjonalne, bo tryb losowy ich nie ma.
- Opcjonalne pola w zapisanych wynikach, bo wyniki pochodzą też z importowanych plików.
- Nazwy `navidromeTracks` i `selectedPlaylists`: ich zmiana zepsułaby rozpoczęte gry i pliki wyników.
- Odwołania „main plan §…” przy regułach silnika: uporządkujemy je, gdy reguły będą przenoszone (krok 2.1).

## Sprawdzenie
- Lint, typy, testy jednostkowe i e2e (pełna partia w obu trybach, wznowienie po przeładowaniu, zapis wyniku).
- Nowe testy: wznowienie gry zapisanej w kształcie z 1.8, razem z polami, które znikają; import wyniku z `trackSourceId`.
- Test podglądów okładek, który udaje grę sprzed migracji, dostaje dzisiejszy kształt gry.
- Review kodu, potem „Stan” planu v6 i ten plan w repo jako `Harmonify v6 — krok 1.9.md`. Bez wpisu w `CHANGELOG.md`, bo dla użytkownika nic się nie zmienia.
