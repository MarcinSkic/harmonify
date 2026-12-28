# Krok 4.1: wspólne komponenty i `musicPlayer` do `src/`

> Zatwierdzony 2026-12-28. Krok 4.1 [planu refaktoru](./Harmonify%20v6%20—%20plan%20refaktoru%20i%20scalenia.md).

Same przenosiny, dla gracza nic się nie zmienia. Repo `harmonify-frontend`, branch `feat/v6-faza-4-wspolna-gra` (założony od aktualnego `main`).
**Działa, gdy:** singleplayer, Home i wyniki nie importują z `@/pages/game`, `@/pages/local` ani `@/pages/navidrome` poza własnym slice'em. Wyjątek: test `HomeView.spec.ts` nadal używa store'u gry.

## 1. Odtwarzanie (z `/game`)
- `stores/musicPlayer.ts` → `src/stores/musicPlayer.ts`, eksport z `@/stores`. Pusty `src/pages/game/stores/` znika.
- Interfejs `MusicPlayer` z `game/types.ts` → `src/types/musicPlayer.ts`, eksport z `@/types`. `PlayedTrack` zostaje w `/game`.
- `PreviewPlayer`, `AudioVisualizer`, `VolumeInput` → `src/components/playback/`.
- `Settings.vue` → `src/components/SettingsButton.vue`. Nowa nazwa, bo obok leży `SettingsSheet.vue`, a to tylko przycisk, który go otwiera.

## 2. Wyświetlanie utworu
- `BaseDisplay` (z `/game`) i `TrackDisplayWithCover` (z `/local`) → `src/components/trackDisplay/`.
- `GuessDisplay` i `TrackDisplay` zostają w `/game`, używa ich tylko multiplayer.
- `useCoverArt` → `src/composables/`.

## 3. Wyniki (z `/local`)
- `GameListItem`, `GameResultTabs` oraz to, z czego się składa: `GameSourceTile`, `RoundBreakdown`, `RoundBreakdownItem` → `src/components/gameResult/`.

## 4. Komponenty Navidrome
- `NavidromeCoverGrid` → `src/components/navidromeCoverGrid/`, bo używają go dwa slice'y (setup gry i przeglądanie biblioteki). Obok typ `NavidromeCoverTile` i `index.ts`, jak w `guessLevelIcon/`. Pusty `src/pages/navidrome/types.ts` znika.
- `NavidromeStatusBadge` → `src/pages/home/components/`, bo używa go tylko Home.
- `NavidromeConnectDialog` zostaje w `/navidrome`: montuje go tylko `App.vue`, czyli powłoka aplikacji, a nie inny slice.

## 5. Testy
- `coverArt.spec.ts` → `src/components/__tests__/`. Przypadek z `ScoringForm` przechodzi do `ScoringForm.spec.ts` w `/local`.
- Nowych testów nie ma, bo zachowanie się nie zmienia. Asercje istniejących zostają bez zmian.

## 6. Dokumentacja
- `CLAUDE.md`: drzewo katalogów. `architectural_patterns.md`: tabela store'ów, „Known debt” (znika punkt o importach między slice'ami), opis `MusicPlayer`. Ścieżki w `code_review.md`, jeśli się zdezaktualizują.
- Plan v6, sekcja „Stan”: 4.1 zrobione, następny 4.2. Bez wpisu w `CHANGELOG.md`, bo to zmiana wewnętrzna.

## Dodatkowo, na prośbę w trakcie
- `NavidromeStatusBadge` pokazuje na stałe tylko adres serwera, a wersję i ID kompilacji po najechaniu lub wejściu klawiaturą. To jedyna zmiana widoczna dla użytkownika: ma własny test, wpis w `CHANGELOG.md` i osobny commit.

## Poza zakresem
- Zmiany w treści komponentów, `localGame.ts`, trasy i nazwa slice'a `/local` (kroki 4.2–4.6).

## Wykonanie i sprawdzenie
- Przenosiny przez `git mv`, żeby została historia plików. Pisze agent `implementer`, potem przegląd robi `vue-code-reviewer`.
- Na końcu lint, type-check, testy jednostkowe i e2e na Node 26, oraz wyszukanie importów łamiących kryterium.
- Zatrzymuję się po 4.1. Commit dopiero po Twojej zgodzie.
