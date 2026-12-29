# Harmonify v6 — krok 5.1: kontrakt pokoju i nowy serwer

> Krok 5.1 [planu refaktoru](./Harmonify%20v6%20—%20plan%20refaktoru%20i%20scalenia.md).
> Kontrakt obejmuje kroki 5.2–5.7; kod w tym kroku powstaje tylko w `harmonify-api`.

## Zasady

- **Prowadzący prowadzi grę, serwer prowadzi pokój.** Serwer zna graczy, drużyny i odpowiedzi.
  Stan gry dostaje od prowadzącego i przekazuje dalej. Czyta z niego tylko `gameId`, `roundNumber`, `acceptsAnswers`
  i `phase`.
- **Serwer wysyła cały stan pokoju po każdej zmianie**, a nie pojedyncze zdarzenia. Telefon, który
  wrócił po uśpieniu, dostaje to samo co reszta, więc powrót nie wymaga osobnych wiadomości.
- **Telefon nie dostaje niczego, co zdradza utwór**, zanim prowadzący pokaże odpowiedź: ani tytułu,
  ani okładki, ani id utworu.
- Wiadomość to `{ "type": "...", "data": { ... } }`. Znika `$type` z nazwami klas C#.

## Połączenie

| Adres | Znaczenie |
|---|---|
| `/create` | nowy pokój, łączący się jest prowadzącym |
| `/game/{kod}` | wejście do pokoju jako widz |
| `/game/{kod}?token={token}` | powrót do pokoju jako ten sam gracz albo prowadzący |

- Kod pokoju: 4 cyfry, losowy, niepowtarzalny wśród otwartych pokoi.
- `token` zna tylko jego właściciel. `id` gracza widzą wszyscy, więc nie może służyć do powrotu
  (dziś służy: każdy może przejąć pokój, wracając z id prowadzącego).
- Przeglądarka nie widzi statusu HTTP nieudanego WebSocketu. Serwer przyjmuje więc połączenie
  i zamyka je kodem, który mówi, co się stało:

| Kod | Powód | Klient |
|---|---|---|
| 4000 | prowadzący zamknął pokój albo pokój wygasł | wraca na Home |
| 4001 | ten sam gracz połączył się z innej karty | nie łączy się ponownie |
| 4004 | nie ma takiego pokoju | „No room with such id” |
| 1000 | gracz wysłał `leave` | koniec, bez ponownego łączenia |
| inny | zerwane połączenie | łączy się ponownie z tokenem |

- Klient trzyma token w `sessionStorage`: przeżywa przeładowanie strony, a każda karta przeglądarki jest
  osobnym graczem.
- Nieznany token w istniejącym pokoju: gracz wchodzi jako nowy widz.
- Rozłączony gracz zostaje na liście z `connected: false` i zachowuje drużynę. Znika dopiero po `leave`.
- Pokój znika po `closeRoom` albo 30 minut po rozłączeniu prowadzącego. Do tego czasu prowadzący
  może przeładować stronę i grać dalej (grę ma u siebie w bazie).
- Serwer pinguje co 20 s, żeby pośrednicy nie zrywali cichych połączeń.

## Serwer → klient

| `type` | Kto | `data` |
|---|---|---|
| `joined` | łączący się, pierwsza wiadomość | `{ roomId, playerId, token, isHost }` |
| `room` | wszyscy, po każdej zmianie | `Room` |
| `answers` | prowadzący, po każdej zmianie i po powrocie | `Answer[]` bieżącej rundy, w kolejności nadejścia |
| `error` | nadawca | `{ code, message }` |

```ts
interface Room {
  id: string
  hostConnected: boolean
  players: { id: string, nickname: string, connected: boolean, teamId: string | null }[] // bez prowadzącego
  teams: { id: string, name: string }[]
  game: GameState | null // null: lobby
  answeredTeamIds: string[] // kto już odpowiedział w tej rundzie, bez treści
}

interface Answer { teamId: string, playerId: string, nickname: string, text: string }

interface GameState {
  gameId: string
  roundNumber: number
  maxRounds: number | null
  phase: 'pickingCategory' | 'playing' | 'scoring' | 'leaderboard' | 'finished'
  acceptsAnswers: boolean // false: odpowiedzi na głos
  currentTeamId: string | null
  combination: { name: string, points: number | null } | null // name z „?” przy wylosowanych wymiarach
  standings: { teamId: string, score: number, roundPoints: number }[] | null // null: prowadzący ukrył wyniki
  track: { title: string, artist: string | null, album: string | null, coverUrl: string | null } | null // od `scoring`
}
```

Kody błędów: `forbidden`, `invalidMessage`, `nameTaken`, `teamNotFound`, `teamLocked`, `answerClosed`,
`alreadyAnswered`.

## Klient → serwer

| `type` | Kto | `data` | Zasady |
|---|---|---|---|
| `changeName` | gracz | `{ nickname }` | 2–50 znaków, niepowtarzalny w pokoju |
| `createTeam` | gracz, prowadzący | `{ name }` | 1–50 znaków, niepowtarzalna. Gracz od razu do niej wchodzi i tylko w lobby; prowadzący także w trakcie gry |
| `joinTeam` | gracz | `{ teamId }` | w lobby dowolnie; w trakcie gry tylko widz bez drużyny (`teamLocked`), żeby nikt nie odpowiedział w rundzie za dwie drużyny |
| `leaveTeam` | gracz | – | tylko w lobby |
| `removeTeam` | prowadzący | `{ teamId }` | tylko w lobby; jej gracze zostają widzami |
| `answer` | gracz z drużyną | `{ gameId, roundNumber, text }` | 1–200 znaków, tylko w fazie `playing` tej rundy i gdy gra ma `acceptsAnswers` (inaczej `answerClosed`); pierwsza odpowiedź drużyny zostaje, kolejne dostają `alreadyAnswered` |
| `publishGame` | prowadzący | `GameState` albo `null` | serwer zapamiętuje i rozsyła; nowe `gameId` albo `roundNumber` czyści odpowiedzi, `null` wraca do lobby |
| `clearAnswers` | prowadzący | – | gdy prowadzący wymusi inny utwór w tej samej rundzie |
| `leave` | gracz | – | usuwa gracza z pokoju |
| `closeRoom` | prowadzący | – | zamyka pokój (4000) |

- Serwer nadaje nowemu graczowi losowy, niepowtarzalny nick (`NameGenerator`).
- Wszystkie pola `GameState` są wymagane, a brak wartości to jawne `null`. Pominięte pole daje
  `invalidMessage`. `track` wysłany w fazie `pickingCategory` albo `playing` serwer wycina.
- Wiadomości bez danych nie mają pola `data`.
- „Lobby” znaczy: `game` to `null` albo `phase` to `finished`.
- Drużyna w grze ma to samo id co w pokoju. Prowadzący może założyć drużynę bez telefonów: ta
  odpowiada na głos, jak w grze lokalnej.
- Wiadomość ma najwyżej 16 KB. Nieczytelna dostaje `invalidMessage`, połączenie zostaje.

## Serwer

Z obecnego kodu zostaje niewiele: timery rund, pauza, punktacja i losowanie utworów znikają, a reszta
ma błędy, których nie warto przenosić:

- dwie wiadomości wysłane naraz do jednego gracza kończą się wyjątkiem (`SendAsync` nie może się nakładać),
- listy pokoi i połączeń są zmieniane z wielu wątków bez blokady,
- polskie znaki psują się na granicy fragmentów wiadomości,
- numery pokoi idą po kolei, a po dojściu do 10 000 mogą się powtórzyć z otwartym pokojem.

Dlatego serwer powstaje od nowa w tym samym repozytorium, na .NET 10 (na .NET 8 skończyło się
wsparcie, a mini serwer jest już na 10).

| Plik | Co |
|---|---|
| `Program.cs` | adresy WebSocket, `/health`, ping |
| `Rooms/Room.cs` | cały stan pokoju i reguły z tabel wyżej; bez WebSocketów i bez czasu systemowego, więc testowalny wprost |
| `Rooms/RoomRegistry.cs` | otwarte pokoje, losowanie kodu |
| `Connections/PlayerConnection.cs` | jeden gracz: odczyt wiadomości i kolejka wysyłki |
| `Connections/RoomSession.cs` | pokój razem z połączeniami: blokada, rozsyłanie stanu, wygaszanie po 30 minutach |
| `Connections/RoomEndpoint.cs` | adresy, wejście i powrót |
| `Messages/*.cs` | typy z kontraktu, serializacja `System.Text.Json` |
| `tests/` | xUnit: reguły pokoju oraz prawdziwe WebSockety na serwerze testowym |

Do usunięcia: `Controllers/`, `Data/`, `Handlers/`, `Services/`, `Models/`, `Helpers/` poza
`NameGenerator.cs`, `exampleMessages.json`, `punctation_function.png`, Swagger. `Dockerfile` przechodzi
na obrazy 10.0. `README.md` opisuje nowy serwer i odsyła do tego kontraktu.

**Wdrożenie:** nowy serwer nie rozumie strony na żywo (gałąź `production`), więc wdrażamy go dopiero
razem z nią.

## Działa, gdy

- `dotnet build` i `dotnet test` przechodzą, a obraz Dockera się buduje.
- Test z trzema prawdziwymi połączeniami: założenie pokoju, dwóch graczy, dwie drużyny, runda,
  po jednej odpowiedzi na drużynę w dobrej kolejności, druga odrzucona.
- Test powrotu: gracz i prowadzący zrywają połączenie i wracają z tokenem do tego samego stanu.
- Test, że telefon nie dostaje `answers`.
