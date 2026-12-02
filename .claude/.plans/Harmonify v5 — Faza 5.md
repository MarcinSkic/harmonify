# Harmonify v5 — Faza 5 — Wygaszenie `harmonify-music-server` i nowy kształt dystrybucji

> Część [planu implementacji](./Harmonify%20v5%20—%20plan%20implementacji.md). Kontekst decyzji
> (D0–D5), fakty o Navidrome i model domenowy — w dokumencie głównym. Zależy od Faz 0–4.

**Wartość:** „Zostaje jeden serwer o dwóch obowiązkach, a w kodzie nie ma martwej biblioteki ani
kontrolek ukrytych dlatego, że są zepsute."

## Decyzje wykonawcze podjęte przy realizacji

| # | Pytanie zostawione w planie | Rozstrzygnięcie |
|---|---|---|
| W1 | Runtime mini serwera (.NET vs lżejszy) | **Zostaje .NET** — kod już istnieje, przepisywanie na inny runtime nie kupuje nic poza rozmiarem artefaktu |
| W2 | Gdzie mieszka mini serwer | **Fizyczna przeprowadzka** do `harmonify-standalone/mini-server/` jako śledzony katalog. Repo `harmonify-music-server` archiwizuje właściciel osobno |
| W3 | Klucz wyszukiwania w `CheatInput` | **`song.id` / `overlayKey` dokładnie, poza tym tytuł** (fragment, bez rozróżniania wielkości liter). `song.id` nie występuje w eksporcie „Export IDs" ani w tabeli utworów, więc sam nie wystarczy; MBID (= `overlayKey`, gdy jest) ma tylko 79% playlisty konkursowej, więc też nie |
| W4 | Cheat a minimalna odległość (Faza 4) | **Sam ją omija, ale liczy się w historii** — wymuszony utwór ląduje w `playedTrackIds` i ma swój worek pól, więc kolejne rundy mierzą dystans także od niego |
| W5 | Kategorie generowane ze źródeł | **Poza zakresem Fazy 5** — decyzja odłożona. Zamiast implementacji: martwy przełącznik znika z UI (patrz zakres) |

## Zakres

- **`harmonify-music-server` nie jest archiwizowany — jest redukowany i wchłaniany** w mini serwer
  wewnątrz `harmonify-standalone` (`mini-server/`, W2), o zakresie ograniczonym do dwóch rzeczy:
  serwowanie wbudowanego frontu (dziś `Web/EmbeddedFrontend.cs`) i proxy `/api/linkPreview` (dziś
  `Web/Router.cs`). Wypada wszystko pozostałe: skaner plików, endpointy audio/okładek/playlist/
  track-list, Basic auth do muzyki, opcje `MusicDirectory`/`MaxPlaylistDepth`, a wraz z nimi
  `TagLibSharp` i powierzchnia OpenAPI/Scalar opisująca nieistniejące już endpointy — te
  odpowiedzialności przejmuje Navidrome.

  Konsekwencje przeprowadzki (W2), będące częścią dostawy: `build-linux.sh`, `build-windows.sh`,
  `.gitignore`, `.claude/docs/build.md`, `CLAUDE.md` i `README.md` w `harmonify-standalone` mówią
  dziś o sub-repo `harmonify-music-server` i o katalogu `music/` — wszystkie muszą opisać nowy układ.

- Wersja hostowana: funkcja serverless `/api/linkPreview` (`harmonify-frontend/api/linkPreview/index.ts`)
  **już istnieje** — zostaje jako jest, a mini serwer dostraja się do niej (§2.1 planu głównego).
  Rozjazdy do usunięcia po stronie .NET: kształt odpowiedzi przy braku parametru `url` i przy URL-u
  niepoprawnym (serverless zwraca JSON `{ error }`, .NET zwraca 400 z model bindingu i gołym tekstem)
  oraz brakujący nagłówek `Cache-Control: public, max-age=604800, immutable`.

- Usunięcie ze slice'a `/local` i z warstwy usług kodu klienta starego serwera muzycznego
  (`services/music-server.ts`, import z serwera w bibliotece) — z wyjątkiem `/api/linkPreview`,
  która zostaje. Pełna lista rezydualności: `services/music-server.ts`, `stores/serverLibrary.ts`,
  `composables/useLoadServerLibrary.ts`, `pages/library/components/ServerImport{Content,Dialog}.vue`,
  `ServerLibraryDisplay.vue`, przycisk „Music server" w `LibraryHeader.vue` wraz z jego obsługą
  w `LibraryView.vue`, oraz zmienne `VITE_MUSIC_SERVER_*` w `.env` / `.env.standalone`.

  **Dotyka zamrożonego slice'a `/game`** (D2): `PreviewPlayer.vue` woła `MusicServerService.needsAuth`
  i `fetchAudioBlobUrl`. Ta gałąź jest martwa z chwilą zniknięcia importu z serwera — jedyne URL-e,
  jakie do niej trafiają, to Spotify i strumień Navidrome (który niesie auth w query stringu), więc
  zwija się do `el.src = playData.uri`. To jedyna zmiana w `/game` i jest usunięciem martwego kodu,
  nie nowym zachowaniem.

- **Naprawa `CheatInput` dla gier Navidrome** (dług zostawiony świadomie w Fazie 2). Kontrolka jest
  dziś **ukryta**, nie naprawiona: `LocalRoundView` podaje `:show-cheat-input="game.source !== 'navidrome'"`.

  Przyczyna jest dokładnie tą samą rezydualnością po starej bibliotece, którą wymiata punkt wyżej:
  `_findTracksInPool` (`src/pages/local/stores/localGame.ts:361`) szuka po `sourceId` w `db.tracks`,
  a gra na Navidrome ma `selectedPlaylistIds: []` i własną zamrożoną pulę w `game.navidromeTracks`.
  Skutek przy odsłoniętej kontrolce: przy pustej starej bibliotece zawsze `'not-found'`, a przy
  niepustej — trafienie ustawia `currentTrackId` spoza zamrożonej puli, `_loadTrack` daje
  `currentTrack = null` i runda renderuje się bez utworu.

  Zakres naprawy:

  - przepisać `_findTracksInPool` na wyszukiwanie w `game.navidromeTracks` wg W3: dokładne trafienie
    po `id` (`song.id`) albo `overlayKey`, w przeciwnym razie dopasowanie po fragmencie tytułu;
  - wieloznaczność staje się przez to częsta, a `song.id` jest nieczytelny — lista kandydatów
    w `CheatInput.vue` musi pokazywać **tytuł, wykonawcę i album**, nie `sourceId`;
  - `_loadTrack` i `_findTracksInPool` przestają sięgać do `db.tracks` (patrz drugie kryterium
    odbioru). Ceną są gry sprzed v5 zapisane na starej bibliotece: przestają się wznawiać. To
    zaakceptowane — `materializePool` już dziś zakłada, że stare gry nie przeżywają migracji, a
    `/local` od Fazy 1 tworzy wyłącznie gry z Navidrome;
  - usunąć prop `showCheatInput` z `CategoryPicker` i przywrócić bezwarunkowe renderowanie.

- **Martwy przełącznik „Playlist categories" znika z UI.** Kategorie generowane ze źródeł są odłożone
  (W5), a przełącznik `generatePlaylistCategories` wraz z polem `generatedCategoryPoints` jest dziś
  widoczny w trybie kategorii i **nie robi nic** — `createNavidromeGame` nigdy go nie podpiął, a Faza 2
  wyrzuciła `PlaylistBasedCategory` z budowania puli. Kontrolka wypada z `LocalGameSettingsForm.vue`;
  pola zostają w `localGameSettingsSchema`, żeby zapisane gry dalej się czytały.

**Kryterium odbioru:** mini serwer wystawia dokładnie dwie rzeczy — wbudowany front i
`/api/linkPreview` — i nic poza tym: w wydanym artefakcie nie ma już endpointów skanera, audio,
okładek, playlist ani track-listy, nie ma Basic auth do muzyki ani opcji
`MusicDirectory`/`MaxPlaylistDepth`, a wersja hostowana obsługuje `/api/linkPreview` z tym samym
kontraktem.

**Drugie kryterium odbioru:** w slice'ie `/local` nie zostaje żadne odwołanie do `db.tracks` ani do
starego serwera muzycznego, a każda kontrolka widoczna w grze na Navidrome faktycznie działa —
żadna nie jest ukryta dlatego, że jest zepsuta, i żadna nie jest widoczna mimo że nic nie robi.
