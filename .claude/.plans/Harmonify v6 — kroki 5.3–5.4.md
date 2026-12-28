# Harmonify v6 — kroki 5.3–5.4: gra widoczna u graczy

> Kroki 5.3 i 5.4 [planu refaktoru](./Harmonify%20v6%20—%20plan%20refaktoru%20i%20scalenia.md).
> Wiadomości: [kontrakt pokoju](./Harmonify%20v6%20—%20krok%205.1.md), bez zmian. Serwer bez zmian.
> Odpowiedzi graczy to 5.5, punktacja pokojowa 5.6, dopracowany koniec gry 5.7.

## Jak to wygląda

- **Prowadzący** klika „Play!” w setupie pokoju i gra na zwykłym ekranie rundy. Pokój musi mieć drużynę
  („Add a team”). Drużyny gry to drużyny pokoju, z tym samym id.
- **Gracz** na `/room/:id` widzi zamiast lobby grę: numer rundy, czyja tura (wyróżnione, gdy jego
  drużyny), kombinację kategorii i jej punkty, fazę. Od pokazania odpowiedzi: utwór z okładką. W fazie
  rankingu: wyniki z punktami rundy. Po grze: ranking końcowy i pod nim lobby.
- Widz bez drużyny może w trakcie gry dołączyć do istniejącej i zmienić nick. Nowych drużyn gracz nie
  zakłada. Gracz z drużyną nie widzi przycisków zmiany drużyny.
- Nic, co wysyłamy przed pokazaniem odpowiedzi, nie zdradza utworu.

## 5.3 — stan gry dla graczy

Gra nie dostaje osobnego interfejsu ani zaczepu w `_enterPhase`. To, co widzą gracze, da się w całości
wyliczyć z gry, więc liczy to czysta funkcja, a pokój obserwuje jej wynik. Dzięki temu nic nie umknie
(zmiana tury, nowa drużyna, ukrycie wyników nie są zmianą fazy), a gra lokalna zostaje nietknięta.

`src/pages/game/stores/gameState.ts`: `toGameState(game, { hideScores, coverUrl }): GameState | null`

- `null` przed pierwszą rundą (`currentRound === 0`).
- `phase`: `finished`, gdy `status` to `finished`, inaczej `roundPhase`.
- `combination`: z `describeRoundCombination`; `null` w `pickingCategory`, po grze i gdy jej nie ma.
- `standings`: `null` przy `hideScores`, ale po grze zawsze są, tak jak u prowadzącego.
  `roundPoints` to ostatnia pozycja `roundScores` albo 0.
- `track`: tylko w `scoring` i `leaderboard`, z `navidromeTracks[currentTrackId]`.
- `currentTeamId`: `null` po grze. Teksty przycięte do 500 znaków, `coverUrl` dłuższy niż 2000 to `null`.

## 5.4 — gra w pokoju

**Adresy.** `/room/:id/game/:gameId/round` (`roomHostRound`) i `/room/:id/game/:gameId/result`
(`roomHostResult`), w układzie i widokach slice'a `game`, z propsem `inRoom`. Układ jest wspólny
z `/room/:id/setup` albo osobny, ale nie może przenosić niczego między grami i pokojami. Skąd widok bierze
id gry i dokąd idzie dalej (runda, wynik, setup), decyduje jedno miejsce, wspólne dla gry lokalnej i pokoju.

**Wejście.** `enter()` kończy się po pierwszej migawce `room`, nie po `joined`, żeby strażnik znał stan
gry. Prowadzący, wchodząc na dowolną swoją stronę pokoju:

| Gra pokoju (`room.game`) | U prowadzącego w bazie | Trafia |
|---|---|---|
| w toku | w toku | na rundę tej gry |
| w toku | skończona | na jej wynik (tam stan się wyśle) |
| w toku | nie ma jej | `publishGame null`, setup |
| brak albo skończona | – | tam, dokąd szedł; runda tylko dla gry w toku, wynik tylko dla skończonej, inaczej setup |

O tym, czy gra jest w toku, decyduje baza, bo migawka z serwera przychodzi chwilę po zakończeniu gry.

**Ogłaszanie.** Composable `useRoomGame()` w widokach rundy i wyniku (tylko w pokoju):

- obserwuje `toGameState` i wysyła `publishGame`, gdy wynik się zmienił, oraz ponownie po odzyskaniu
  połączenia. Nic nie wysyła, dopóki strona rundy się nie otworzy, więc nieudany start nie zostawia śladu;
- dokłada do gry w toku drużyny, które doszły w pokoju. „Add team” na ekranie rundy zakłada drużynę
  w pokoju, a do gry trafia ona z migawki (`teamsStore.addTeam` przyjmuje id). Zajęta albo za długa
  nazwa: komunikat;
- pobiera okładkę dla graczy przy starcie utworu: `NavidromeService.getPublicCoverUrl(albumId)` przez
  `getAlbumInfo2`, obraz średni. Nie zapisujemy jej w bazie. Brak albo błąd to `null`, bez komunikatu;
  spóźniona odpowiedź dla poprzedniego utworu jest pomijana.

**Id drużyn.** `GameSetup.teams` przyjmuje opcjonalne `id`. Gra zapamiętuje opcjonalne `roomId`.

**Wyjście prowadzącego.** W rundzie nagłówek pokazuje kod pokoju obok informacji o rundzie, a X otwiera
znane okno: „Finish early” prowadzi do wyniku, „Pause game” na Home (pokój czeka), „Quit” kończy grę
i zamyka pokój. Na wyniku „New game” prowadzi do setupu pokoju, X zamyka pokój jak w setupie. Lista
niedokończonych gier na Home (jeśli taka jest) otwiera grę w pokoju, gdy to pokój tej karty; bez niego
gra toczy się lokalnie.

**Strona gracza.** `RoomView` wybiera lobby albo grę; części gry w `src/pages/room/components/`. Bez
okładki albo gdy się nie wczyta: ikona zastępcza. Projekt najpierw na telefon (360 px).

## Działa, gdy

- Testy: `toGameState` (każda faza, brak wycieku utworu przed `scoring`, ukryte wyniki, koniec gry);
  strażnicy z tabeli; ogłaszanie (bez rundy 0, po powrocie połączenia, bez powtórek, tylko w pokoju);
  drużyny z pokoju; okładka; strona gracza w każdej fazie; setup w pokoju startuje grę.
- `e2e/local-mode.spec.ts` i `e2e/contests.spec.ts` bez zmian.
- Z prawdziwym serwerem: dwie rundy w obu trybach, karty graczy zgodne z ekranem prowadzącego,
  przeładowanie prowadzącego w każdej fazie, wyjście na Home i powrót, druga gra w tym samym pokoju.
- Dokumentacja (`architectural_patterns.md`, `CLAUDE.md`) i CHANGELOG (gry w pokoju znów ruszają)
  opisują nowy stan.
