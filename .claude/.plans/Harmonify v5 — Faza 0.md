# Harmonify v5 — Faza 0 — Połączenie z Navidrome (bez gry)

> Część [planu implementacji](./Harmonify%20v5%20—%20plan%20implementacji.md). Kontekst decyzji
> (D0–D5), fakty o Navidrome i model domenowy — w dokumencie głównym.

**Wartość:** „Podłączam Harmonify do swojego Navidrome i widzę swoją bibliotekę."

## Zakres

- Wybór serwera przy wejściu na stronę, zapisywany lokalnie: adres, użytkownik, hasło, test
  połączenia, czytelne komunikaty błędów. **Jeden aktywny serwer, bez listy** — dane lokalne nie
  mają wymiaru „serwer", bo klucz adnotacji jest przenośny między instancjami (§3 planu głównego).
- Warstwa dostępu do Navidrome jako jeden izolowany moduł — jedyne miejsce w kodzie, które wie
  o natywnym API (mitygacja ryzyka niestabilnego API).
- Podział API: **Subsonic** (stabilne) do streamu, okładek, list albumów/playlist; **natywne**
  (niestabilne) wyłącznie tam, gdzie potrzebne są custom tagi.
- Przeglądanie biblioteki: **albumy i playlisty** (dokładnie te dwa byty, foldery wykluczone),
  utwory z podglądem tagów.
- Detekcja wersji Navidrome + ostrzeżenie poza przetestowanym zakresem.
- Dokumentacja: konfiguracja `Tags.*` dla `grouping`, `work`, `popularity` i dlaczego trzeba
  zrobić pełny skan.

**Kryterium odbioru:** po podaniu adresu i loginu widzę listę albumów i playlist, mogę odsłuchać
dowolny utwór i zobaczyć jego custom tagi. Zła konfiguracja daje komunikat mówiący, co poprawić.

**Bramka wyjścia:** D3 musi być rozstrzygnięta przed Fazą 1 (rozstrzygnięta, §3 planu głównego).

---

## Plan techniczny (per-plik)

Cel: użytkownik podaje adres + login, aplikacja weryfikuje połączenie, zapamiętuje sesję lokalnie
i pozwala przeglądać albumy/playlisty, odsłuchać utwór i zobaczyć custom tagi. Zła konfiguracja
mówi, co poprawić. **Faza 0 nie dotyka gry** — stary `music-server` żyje nietknięty aż do Fazy 1/5.

Decyzje podjęte przed planem:

| # | Decyzja |
|---|---|
| Gałąź | nowa gałąź `feat/v5-faza-0-navidrome` w `harmonify-frontend` (dalsze fazy v5 pójdą na `main`) |
| Poświadczenia | **hasło nigdy nie jest zapisywane** — jak w webowym kliencie Navidrome. Trzymamy JWT + `subsonicSalt`/`subsonicToken`; po wygaśnięciu sesji aplikacja prosi o hasło ponownie. Przeglądarka nie ma szyfrowanego schowka nadającego się do tego celu |
| Onboarding | modal na wejściu, zamykalny; trasy zależne od Navidrome mają guard → toast + powrót na Home. Status połączenia widoczny w rogu Home |
| Miejsce UI | nowy slice `src/pages/navidrome/`; `/library` (music-server + Spotify) zostaje nietknięty |

---

### 1. Warstwa dostępu — `src/services/navidrome/`

Jedyne miejsce w kodzie, które wie o API Navidrome. **Niezmiennik do review: żaden plik spoza tego
katalogu nie buduje URL-a do Navidrome ani nie woła `/rest/*` / `/api/*`.**

```
src/services/navidrome/
├── index.ts        # publiczna powierzchnia modułu
├── errors.ts       # taksonomia błędów + mapowanie na komunikaty
├── schemas.ts      # schematy Zod obu API
├── credentials.ts  # wyprowadzenie subsonicSalt/subsonicToken, kształt sesji
├── client.ts       # niskopoziomowy fetch: base URL, auth, mapowanie błędów, odświeżanie JWT
├── subsonic.ts     # STABILNE API: ping, albumy, playlisty, utwory, URL streamu i okładki
└── native.ts       # NIESTABILNE API: logowanie + tagi utworu (i nic więcej)
```

Barrel `src/services/index.ts` dostaje `export * as NavidromeService from './navidrome'`.

#### 1.1 `credentials.ts` — poświadczenia bez hasła

Subsonic uwierzytelnia się parą `s` (salt) + `t` = `md5(password + salt)`. **Salt wybiera klient**,
więc parę liczymy sami przy logowaniu i hasło od razu porzucamy.

- Nowa zależność: `js-md5` (Web Crypto nie ma MD5).
- `deriveSubsonicCredentials(password: string): { salt: string, token: string }` — salt z
  `crypto.getRandomValues` (16 znaków hex).
- `navidromeSessionSchema` (Zod): `{ baseUrl, username, subsonicSalt, subsonicToken, jwt, serverVersion }`.
- **Do dokumentacji:** `subsonicToken` jest równoważny hasłu w sensie odtwarzalności żądań —
  Navidrome trzyma go tak samo. Zysk: nie wycieka hasła, którego użytkownik mógł użyć gdzie indziej.

#### 1.2 `errors.ts` — taksonomia z drogą detekcji

`class NavidromeError extends Error` z polem `kind` i gotowym, polskim `message`:

| `kind` | Jak wykrywamy |
|---|---|
| `mixedContent` | przed jakimkolwiek `fetch`: `location.protocol === 'https:'` i `new URL(baseUrl).protocol === 'http:'` |
| `unreachable` | `fetch` rzuca `TypeError` **i** sonda `no-cors` też rzuca |
| `cors` | `fetch` rzuca `TypeError`, ale sonda `no-cors` na `/ping.view` przechodzi (`opaque`) |
| `badCredentials` | Subsonic `failed` z `error.code` 40, lub `/auth/login` → 401 |
| `sessionExpired` | 401 na żądaniu z zapisanym JWT |
| `rateLimited` | 429 |
| `notNavidrome` | ping OK, ale `type !== 'navidrome'` |
| `unsupportedShape` | `safeParse` odpowiedzi natywnego API nie przechodzi (sygnał niekompatybilności wersji, nie błąd sieci) |
| `serverError` | 5xx |

**Kolejność detekcji ma znaczenie:** `mixedContent` sprawdzamy pierwszy, bo przeglądarka blokuje
takie żądanie zanim wyjdzie ze strony (sonda `no-cors` też zablokowana) — bez tego poprawny adres
`http://192.168.x.x:4533` w wersji hostowanej (HTTPS) dostałby mylący komunikat „zły adres". Sonda
CORS (`probeReachability(baseUrl)`) to jedyny sposób odróżnienia „zły adres" od „CORS", bo `fetch`
w obu przypadkach daje ten sam nieprzejrzysty `TypeError: Failed to fetch`.

#### 1.3 `client.ts`

- `subsonicFetch(path, params)` — dokleja `u`, `t`, `s`, `v=1.16.1`, `c=harmonify`, `f=json`;
  parsuje `subsonic-response`; `status: 'failed'` → mapowanie `error.code` na `NavidromeError`.
- `nativeFetch(path, init)` — nagłówek `x-nd-authorization: Bearer <jwt>`; **czyta ten nagłówek
  z odpowiedzi i aktualizuje zapisany JWT** (Navidrome odświeża token przy każdym żądaniu).
- Obie funkcje owijają `fetch` w mapowanie na `NavidromeError` — nigdzie indziej nie ma `try/catch`
  wokół surowego `fetch`.
- Natywne API: `safeParse` (porażka → `unsupportedShape`). Subsonic: `parse` (kontrakt wersjonowany).

#### 1.4 `subsonic.ts` — STABILNE API

| Funkcja | Endpoint |
|---|---|
| `ping()` → `{ serverVersion, type }` | `/rest/ping.view` |
| `getAlbums({ offset, size })` | `/rest/getAlbumList2.view?type=alphabeticalByName` |
| `getAlbum(id)` → album + utwory | `/rest/getAlbum.view` |
| `getPlaylists()` | `/rest/getPlaylists.view` |
| `getPlaylist(id)` → playlista + utwory | `/rest/getPlaylist.view` |
| `getStreamUrl(songId)` | `/rest/stream.view` — URL z auth w query, wprost do `<audio src>` |
| `getCoverArtUrl(id, size?)` | `/rest/getCoverArt.view` |

`subsonicSongSchema`: `id`, `title`, `artist`, `album`, `albumId`, `discNumber`, `track`,
`duration`, `musicBrainzId`. `musicBrainzId` tu jest tylko podglądem UI — wyprowadzanie klucza
adnotacji to Faza 1.

#### 1.5 `native.ts` — NIESTABILNE API, minimalna powierzchnia

Dokładnie dwie funkcje:

- `login(baseUrl, username, password)` → `POST /auth/login` → `{ jwt, username }`. Schemat
  `.loose()` — nadmiarowe pola nie wywracają parsowania.
- `getSongTags(songId)` → `GET /api/song/<id>` → `Record<string, string[]>` po normalizacji.
  **Krytyczne:** `tags` ma po stronie Navidrome `json:"tags,omitempty"` — utwór bez custom tagów
  w ogóle go nie ma w odpowiedzi. Musi być w schemacie opcjonalne, brak normalizowany do `{}`.
  Wymóg obowiązkowy sprawiłby, że każdy nieotagowany utwór zgłaszałby `unsupportedShape` —
  odwrotny sygnał, i to dla większości biblioteki.

Poza Fazą 0: `/api/tag`, filtrowanie po wartościach tagów, `/api/song` z filtrami — to Faza 2.

#### 1.6 Detekcja wersji

```ts
export const NAVIDROME_TESTED_RANGE = { min: '0.54.0', maxExclusive: '0.60.0' }
export function isVersionTested(version: string): boolean
```

Poza zakresem → ostrzeżenie (toast warning), nigdy blokada. Porównanie semver-like, czyste funkcje,
testy. Górna granica = wersja faktycznie zweryfikowana ręcznie przy odbiorze fazy (udokumentowane
pokrętło, nie stała na zawsze).

---

### 2. Stan aplikacji — `src/stores/navidrome.ts`

Nowy shared store, styl setup, dodany do barrela `src/stores/index.ts`.

- Sesja persystowana `useStorage()` z kluczem `LOCAL_STORAGE.NAVIDROME_SESSION` (nowy wpis
  w `src/consts.ts` — nigdy surowy `localStorage`, nigdy inline string).
- `status: 'disconnected' | 'connecting' | 'connected' | 'expired'`.
- `connectDialogOpen: ref(false)` oraz `dismissedThisSession: ref(false)` — nieperystowane, żeby
  modal nie wyskakiwał przy każdej zmianie trasy po zamknięciu.
- Akcje: `connect({ baseUrl, username, password })`, `verifySession()` (ping na starcie aplikacji),
  `disconnect()`, `openConnectDialog()`.
- `isConnected` jako computed — czyta go guard i badge.

---

### 3. Slice `src/pages/navidrome/`

```
src/pages/navidrome/
├── NavidromeLibraryView.vue            # przeglądanie: zakładki Albumy / Playlisty
└── components/
    ├── NavidromeConnectDialog.vue      # modal logowania (adres, login, hasło, test połączenia)
    ├── NavidromeStatusBadge.vue        # status w rogu Home
    ├── NavidromeAlbumGrid.vue          # siatka albumów z okładkami
    ├── NavidromePlaylistList.vue       # lista playlist
    ├── NavidromeTrackTable.vue         # utwory wybranego albumu/playlisty
    ├── NavidromeTrackTags.vue          # dialog z tagami utworu (native /api/song)
    └── NavidromeAudioPreview.vue       # proste <audio> na URL-u streamu
```

- UI wyłącznie z `src/components/ui/` (shadcn-vue): `Dialog`, `Tabs`, `Table`, `Input`, `Label`,
  `Button`, `Badge`, `ScrollArea`, `Skeleton`. Brakujące instalujemy przez
  `pnpm dlx shadcn-vue@latest add <name>`, nie piszemy ręcznie.
- Odsłuch to zwykły `<audio>` na URL-u ze Subsonic (auth w query), nie nowa implementacja
  `MusicPlayer` — Faza 0 jest „bez gry".
- `NavidromeTrackTags.vue` woła `getSongTags(id)` dopiero po kliknięciu — jedno wywołanie
  niestabilnego API, na żądanie.
- Ładowanie albumów/playlist: composable `src/composables/useLoadNavidromeLibrary.ts` w kształcie
  istniejącego `useLoadServerLibrary.ts` (`onMounted`, ładuje raz, `toast.error` przy porażce).

#### 3.1 Modal na wejściu

`src/pages/App.vue` montuje `NavidromeConnectDialog` obok `RouterView` i `Toaster`. Na starcie
aplikacji leci `verifySession()`: sesja OK → `connected`; brak/wygasła → otwórz modal (przy
wygasłej: adres i login wypełnione, pytamy tylko o hasło).

#### 3.2 Trasy i guard — `src/router/index.ts`

```
/navidrome            → NavidromeLibraryView   (beforeEnter: beforeNavidromeEnter)
```

`beforeNavidromeEnter`: gdy `!isConnected` → `toast.error('Podłącz Navidrome…')`,
`openConnectDialog()`, `return { name: 'home' }`. Wzorzec ten sam co `beforeLocalGameEnter`.

#### 3.3 Home

`src/pages/home/HomeView.vue`: `NavidromeStatusBadge` w rogu (zielona kropka + host + wersja
serwera, albo szare „Nie podłączono" otwierające modal) + kafelek do `/navidrome`. Reszta bez zmian.

---

### 4. Dokumentacja

**Nowy plik `docs/navidrome-setup.md`** (repo `harmonify-frontend`), podlinkowany z `README.md`
i `NavidromeConnectDialog`:

- konfiguracja `Tags.grouping.*` i `Tags.work.*` (`Aliases`, `Type`, `Split`, `MaxLength`) — tylko te dwa,
- dlaczego `popularity` nie jest tagiem w plikach (pole nakładki Harmonify, §4.1.1 planu głównego),
- dlaczego po zmianie konfiguracji tagów konieczny jest pełny skan,
- przetestowany zakres wersji Navidrome + dlaczego API natywne jest niestabilne,
- co robić przy błędzie CORS (reverse proxy, `AllowedOrigins`),
- nota o tym, co Harmonify zapisuje w przeglądarce (JWT + token Subsonic, nigdy hasło).

---

### 5. Testy — `src/services/navidrome/__tests__/`

Vitest, czyste funkcje (bez sieci, bez Vue, bez Dexie):

- `credentials.spec.ts` — wektor **z oficjalnej specyfikacji Subsonic** (hasło `sesame`, salt
  `c19b2d` → token `26719a1196d2a940705a59634eb18eab`; asercja przez tę samą bibliotekę byłaby
  tautologią, przypięty wektor złapie odwróconą konkatenację lub złe kodowanie). Osobno: salt
  losowy i różny przy każdym wywołaniu.
- `errors.spec.ts` — mapowanie kodów Subsonic i statusów HTTP na `kind`; osobno `mixedContent`
  wykryty bez żadnego `fetch`.
- `version.spec.ts` — `isVersionTested` dla granic zakresu, wersji spoza, wersji śmieciowej.
- `schemas.spec.ts` — normalizacja mapy tagów: brak `tags` → `{}`, wartość pojedyncza i wielokrotna
  dają zawsze `string[]`; `safeParse` na obcym kształcie natywnej odpowiedzi zawodzi.

Sieć mockowana `vi.stubGlobal('fetch', …)` w testach `client.ts`.

---

### 6. Czego Faza 0 nie robi (zakres zamknięty)

- Nie modyfikuje ani nie usuwa `src/services/music-server.ts`, `src/stores/serverLibrary.ts`,
  `ServerImportDialog.vue`, `ServerLibraryDisplay.vue` ani `/library`.
- Nie tworzy nakładki lokalnej (`playbackRange`, `previewImageUrl`, `popularity`) ani klucza
  `musicBrainzId` → `albumId|disc|track|title` — to Faza 1.
- Nie importuje niczego z Navidrome do IndexedDB. Zero migracji Dexie.
- Nie dotyka `/game`, Spotify ani multiplayera (D2).
- Nie implementuje kategorii, filtrowania po tagach ani `/api/tag` — to Faza 2.
- Nie tworzy nowej implementacji `MusicPlayer`.

Konwencje czytamy z `src/services/`, `src/stores/`, `src/pages/library/` — nie z `src/pages/local/`
(świadomy dług, nie wzorzec).

---

### 7. Weryfikacja

Automatyczna, w `harmonify-frontend/`:

```bash
pnpm lint:fix
pnpm type-check
pnpm vitest run
```

Ręczna (kryterium odbioru z planu v5):

1. Świeża przeglądarka → `/` → wyskakuje modal połączenia.
2. Zamykam modal → klikam kafelek Navidrome → toast „Podłącz Navidrome…" i zostaję na Home.
3. Zły adres → komunikat o nieosiągalnym serwerze. Złe hasło → komunikat o błędnych poświadczeniach.
4. Poprawne dane → badge zmienia się na zielony z wersją serwera.
5. `/navidrome` → albumy i playlisty, wchodzę w album → lista utworów.
6. Odsłuchuję dowolny utwór.
7. Otwieram tagi utworu → widzę `grouping`/`work` (o ile skonfigurowane). `popularity` nie ma
   prawa się pojawić — to pole nakładki, dochodzi w Fazie 1.
8. Reload strony → sesja odtworzona bez pytania o hasło.
9. Wersja spoza `NAVIDROME_TESTED_RANGE` → toast ostrzegawczy, aplikacja działa dalej.

Punkty 3–9 wymagają działającego Navidrome — wykonuje je właściciel projektu, agent ich nie odtworzy.
