# Harmonify v6 — kroki 5.7–5.8: koniec gry i usunięcie starego przebiegu

> Kroki 5.7 i 5.8 [planu refaktoru](./Harmonify%20v6%20—%20plan%20refaktoru%20i%20scalenia.md).
> Serwer i kontrakt bez zmian.

## 5.7 — koniec gry i powroty

Zapis wyniku u prowadzącego, ranking końcowy u graczy, „New game” i powroty działają od 5.4. Tu
sprawdzamy całość z prawdziwym serwerem i naprawiamy tylko to, co nie zadziała:

- Partia kończy się sama: po ostatniej rundzie (`maxRounds`) i po wyczerpaniu puli, także przy ukrytych
  wynikach. Prowadzący trafia na wynik, gracze widzą ranking końcowy z tymi samymi punktami.
- Wynik jest w historii prowadzącego, gdy zapis jest włączony, i nie ma go, gdy wyłączony. Nie zawiera
  kodu pokoju, tokenu ani adresu okładki dla graczy.
- Gracz wraca do tego samego miejsca, drużyny i blokady odpowiedzi po przeładowaniu w każdej fazie, także
  po końcu gry, i po zerwaniu połączenia, które przetrwało zmianę rundy.
- Prowadzący wraca po przeładowaniu na wyniku; „New game” zaczyna drugą partię od zera u wszystkich.
- Zamknięcie pokoju po grze odsyła graczy na Home.

## 5.8 — usunięcie starego przebiegu gry

**Znika:**

- widoki `RoundView`, `RoundResultView`, `ResultView`, `DesktopResultView`, `MobileResultView`,
- store'y `connection`, `gameData`, `result`,
- `types/message.ts`, `types/spotify.ts` i schematy starych wiadomości z `types/game.ts`.

**Zostaje jako baza opcji z S9** (punktacja z czasu, odpowiedzi przez podpowiedzi): `SearchInput`
z opcją, `CircularTimer`, `AutoplayButton` z `NoRepeat`, `PlaybackControls`, `PlayerResults`,
`PlayerResult`, `GameResults`, `PlayedTrack`, `GuessDisplay`, `TrackDisplay`, `LoadingIndicator`,
`PauseBackdrop`.

- Trafiają do jednego folderu `src/pages/room/race/`, z krótkim plikiem README: czym są, że nic ich dziś nie używa
  i dlaczego zostają. Poza tym folderem nie ma nieużywanego kodu starej gry.
- Dane dostają przez propsy, a zdarzenia oddają przez `emit`, bez starych store'ów i schematów. Kształty
  to zwykłe interfejsy przy komponentach. Wygląd i zachowanie bez zmian; nie dopisujemy funkcji.
- Typy używane przez resztę aplikacji przechodzą tam, gdzie ich miejsce: `nicknameSchema` do
  `types/room.ts`, `MusicPlayData` do `types/musicPlayer.ts`, poziom odpowiedzi do ikony albo silnika,
  bez wartości, których nic nie używa.
- Ustawienia, klucze `localStorage`, stałe, style i zależności z `package.json`, których po tym nic nie
  używa, znikają. Te potrzebne komponentom z `race/` zostają.

## Działa, gdy

- Build, type-check, lint, testy jednostkowe i e2e przechodzą; `grep` po nazwach starych store'ów, typach
  Spotify i `$type` nic nie znajduje poza historią zmian.
- Gra lokalna i pokój bez zmian w wyglądzie i zachowaniu.
- `CLAUDE.md`, `architectural_patterns.md`, `code_review.md` i README opisują tylko nowy multiplayer.
