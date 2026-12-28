# Harmonify v6 — krok 5.2: lobby

> Krok 5.2 [planu refaktoru](./Harmonify%20v6%20—%20plan%20refaktoru%20i%20scalenia.md).
> Wiadomości: [kontrakt pokoju](./Harmonify%20v6%20—%20krok%205.1.md). Zależy tylko od kontraktu,
> więc może powstawać równolegle z serwerem.

## Jak to wygląda

- **Prowadzący** klika „Create room” i trafia do zwykłego setupu gry pod `/room/:id/setup`. Zamiast
  własnej listy drużyn widzi drużyny pokoju z graczami i widzów. W nagłówku jest kod pokoju i kopiowanie
  linku `/room/:id`. „Play!” jest w pokoju wyłączone do kroku 5.4.
- **Gracz** wpisuje kod na Home albo otwiera link. Pod `/room/:id` jest jedna strona gracza: jej
  zawartość zależy od stanu pokoju, a nie od adresu. W tym kroku pokazuje lobby: pole z nickiem,
  drużyny („Join” / „Leave”), założenie drużyny, widzów i „Waiting for the host to start”.
- Gracz nie potrzebuje Navidrome. Prowadzący potrzebuje, jak przy grze lokalnej: bez połączenia
  pokój w ogóle nie powstaje.
- Zła rola pod adresem: prowadzący na `/room/:id` przechodzi do setupu, gracz na `/room/:id/setup`
  na stronę gracza.
- Zerwane połączenie: pasek „Reconnecting…”, potem ten sam stan. Gdy rozłączony jest prowadzący,
  gracze widzą, że pokój na niego czeka.

## Wejście i wyjście

- Połączenie żyje, dopóki otwarta jest strona pokoju. „Wstecz” na Home tylko rozłącza: gracz zostaje
  na liście jako nieobecny, a pokój czeka na prowadzącego. Powrót pod ten sam adres przywraca wszystko.
- Prowadzący, który wrócił na Home, widzi zamiast „Create room” powrót do swojego pokoju.
- X u gracza wysyła `leave`. X u prowadzącego zamyka pokój, z pytaniem, gdy ktoś w nim jest.
- Zamknięcie 4000 i 4004: komunikat i Home. 4001: komunikat, że pokój otwarto w innej karcie, bez
  ponownego łączenia.

## Kod

| Miejsce | Co |
|---|---|
| `src/types/room.ts` | schematy Zod kontraktu (wiadomości w obie strony, `Room`, `Answer`, `GameState`) |
| `src/services/roomConnection.ts` | jedno połączenie: wysyłka, sprawdzanie wiadomości, ponowne łączenie z rosnącą przerwą, a od razu po powrocie karty na wierzch i po odzyskaniu sieci. Bez Pinii i routera |
| `src/stores/room.ts` | stan pokoju, kim jestem, akcje; token w `sessionStorage` osobno dla każdego pokoju |
| `src/components/room/` | lista drużyn z graczami, formularz drużyny, pasek stanu połączenia: używają ich oba slice'y |
| `src/pages/room/` | strona gracza i jej układ |
| `src/pages/game/setup/`, `layout/` | setup w pokoju: drużyny z pokoju, kod w nagłówku, zamknięcie pokoju |
| `src/router/index.ts` | `/room/:id` (`room`), `/room/:id/setup` (`roomHostSetup`, widoki slice'a `game`) |

- Nick zapisany w `localStorage` jest wysyłany po wejściu. Gdy jest zajęty, zostaje nadany przez serwer,
  bez komunikatu, bo gracz o nic nie prosił; zapisany nick się nie zmienia. To zwykły przypadek przy kilku
  kartach jednej przeglądarki. Błąd pokazuje się przy nicku wpisanym w pole.
- Gra lokalna pod `/game/setup` zachowuje się dokładnie jak dotąd, także gdy pokój czeka w tle.
- Stare trasy pokoju (`roomSetup`, `roomRound`, `roomRoundResult`, `roomResult`) i stary ekran lobby
  znikają. Pozostałe stare widoki i store'y (`connection`, `gameData`, `result`) zostają nieużywane do
  kroku 5.8.

## Działa, gdy

- Testy: schematy; połączenie na udawanym WebSockecie i zegarze (powrót z tokenem, każdy kod
  zamknięcia, zepsuta wiadomość); store; strona gracza; setup w pokoju i bez niego; strażnicy tras.
- `e2e/local-mode.spec.ts` i `e2e/contests.spec.ts` przechodzą bez zmian.
- Z prawdziwym serwerem: prowadzący i dwie karty, założenie drużyny, dołączenie, ta sama lista
  u wszystkich, przeładowanie każdej karty.
