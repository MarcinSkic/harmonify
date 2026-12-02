# Harmonify v5 — Faza 6 — Podglądy okładek działają na ścieżce Navidrome

> Część [planu implementacji](./Harmonify%20v5%20—%20plan%20implementacji.md). Kontekst decyzji
> (D0–D5) i §2.1 „Proxy `linkPreview`" — w dokumencie głównym. Zależy od
> [Fazy 5](./Harmonify%20v5%20—%20Faza%205.md), która domknęła parytet obu implementacji proxy.
>
> „Faza 6" to szósta faza **v5**, nie [Harmonify v6](./Harmonify%20v6.md) — tamten dokument opisuje
> przepisanie silnika i multiplayer i jest niezależny.

**Wartość:** „Wpisuję URL okładki w nakładce utworu Navidrome i widzę ten obrazek w rundzie —
a nie tylko w okienku, w którym go wpisałem."

## Skąd ta faza

Faza 5 doprowadziła obie implementacje `/api/linkPreview` do parytetu i zweryfikowała je na
zbudowanym artefakcie. Przy okazji wyszło pytanie, którego żadna wcześniejsza faza nie zadała:
**czy w trybie Navidrome cokolwiek do tego proxy dzwoni.** Nie dzwoni. Proxy jest sprawne po obu
stronach i nikt go nie woła.

To ta sama rodzina długu co `CheatInput` naprawiony w Fazie 5: podsystem `linkPreviews` przeszedł
migrację na Navidrome nietknięty, ale **wejście do niego zostało po stronie starej biblioteki**.

## Diagnoza — gdzie łańcuch jest przerwany

Rekord w `db.linkPreviews` powstaje wyłącznie w `ensurePreviewRecord`
(`src/services/link-preview.ts:13`), a ta ma dziś dokładnie jednego wołacza spoza modułu:
`triggerForUrls` (`:80`), wołane z `src/pages/library/components/CsvImportButton.vue:24` — czyli
z importu CSV **starej** biblioteki. Pozostałe dwa wejścia niczego nie tworzą: `retryPreview` (`:86`)
aktualizuje istniejący rekord, `startupSync` (`:96`) przemiela to, co już leży w kolejce.

Ścieżka Navidrome nie dotyka tego wcale:

| Miejsce | Co robi | Czy kolejkuje |
|---|---|---|
| `NavidromeTrackOverlayDialog.vue:127` | `upsertOverlay({ previewImageUrl })` | **nie** |
| `NavidromeOverlayCsvImportButton.vue:35` | to samo, per wiersz CSV | **nie** |
| `NavidromeTrackTable.vue:102` | `upsertOverlay({ enabled })` — zachowuje istniejący URL | **nie** |

Skutek: URL dociera aż do rundy (`materializePool` → `toDisplayTrack` → `ScoringForm`), ale
`useLinkPreview` robi `db.linkPreviews.get(url)` → `undefined` → `blobUrl = null`, więc
`ScoringForm.vue:94` nigdy nie renderuje obrazka i spada na okładkę albumu. Tak samo
`RoundBreakdownItem.vue:75` w podsumowaniu rundy.

**Dlaczego to wygląda, jakby działało:** `NavidromeTrackOverlayDialog.vue:185` pokazuje podgląd
zwykłym `<img :src="previewImageUrl">` prosto z obcej domeny. Przeglądarka ładuje `<img>`
cross-origin bez pośrednika — to `fetch` do Bloba wymaga proxy. Prowadzący widzi obrazek przy
wpisywaniu i nie widzi go w grze, co jest najgorszą możliwą kombinacją: błąd nie zgłasza się
w momencie, w którym dałoby się go poprawić.

**Zweryfikowane przy planowaniu:** `useLiveQuery` (`src/composables/useLiveQuery.ts:11`) to
prawdziwy dexie `liveQuery`, a nie jednorazowy odczyt na zmianę zależności. Gdy blob wyląduje
w bazie w trakcie rundy, `ScoringForm` przerysuje się sam — kryterium „bez restartu aplikacji"
nie wymaga niczego ponad naprawę kolejkowania.

## Pułapka, która przesądza o kształcie naprawy

Samo dorzucenie `ensurePreviewRecord` + `processQueue` do zapisu **nie wystarczy dla importu CSV**,
i to jest jedyny nieoczywisty fragment tej fazy.

`processQueue` (`:24`) chroni się flagą `isRunning` i pobiera zbiór do przemielenia **raz**, przez
`.toArray()` na wejściu (`:30-38`). Import CSV woła zapis w pętli po wierszach
(`NavidromeOverlayCsvImportButton.vue:54-55`). Więc jeśli kolejkowanie siedzi przy zapisie:

1. wiersz 1 kolejkuje URL i odpala `processQueue` (bez `await` — fire-and-forget),
2. kolejka robi snapshot i zaczyna drenaż, `isRunning = true`,
3. wiersze 2..N dopisują rekordy, ale ich `processQueue` **wychodzi natychmiast** przez `isRunning`,
4. drenaż kończy pierwszy snapshot, zwalnia flagę — i **nic go już nie budzi**.

Ogon importu zostaje w stanie `pending` do następnego startu aplikacji. Objaw dla prowadzącego:
„zaimportowałem 200 wierszy, część okładek jest, część nie, po restarcie są wszystkie" — czyli
błąd wyglądający na losowy.

Dlatego naprawa musi objąć **sam `processQueue`**: po opróżnieniu snapshotu ma sprawdzić, czy
w międzyczasie nie przybyło pracy, i mielić aż do pustej kolejki. Bez tego każdy wariant
kolejkowania per zapis ma ten sam ogon.

## Co jeszcze w tym podsystemie jest martwe

- **`retryPreview` (`link-preview.ts:86`) nie ma żadnego wołacza.** Ponowienie ręczne istnieje jako
  funkcja i nie istnieje jako przycisk.
- **`status` zwracany z `useLinkPreview` nie jest przez nikogo destrukturyzowany** — wszystkie trzy
  konsumenty biorą sam `blobUrl`. Stan `error` po wyczerpaniu `MAX_RETRIES` jest niewidoczny
  wszędzie, nie tylko w trybie Navidrome.
- **Tabela utworów Navidrome nie pokazuje, czy utwór ma podgląd** — kolumny to `#`, `Track`,
  `Artist`, `Length`, `Enabled` i akcje. Stara `TrackRow.vue` miniaturę pokazywała.

## Zakres

- Zapis `previewImageUrl` na ścieżce Navidrome kolejkuje pobranie podglądu (dialog nakładki, import
  CSV nakładki).
- `processQueue` domiela pracę dopisaną w trakcie drenażu (patrz „Pułapka" wyżej).
- Nakładki zapisane **przed** tą fazą dostają podglądy bez ręcznej akcji użytkownika.
- Prowadzący dowiaduje się o nieudanym podglądzie wtedy, kiedy może zareagować — nie w rundzie.
- **Poza zakresem:** kontrakt `/api/linkPreview` (Faza 5 go domknęła i zweryfikowała), slice
  `/library` wraz z `CsvImportButton.vue` i `TrackRow.vue` (stara biblioteka przeżyła Fazę 5
  świadomie), kolumna „ma podgląd" w tabeli utworów Navidrome, oraz raportowanie diagnostyczne
  silnika ([Harmonify v6](./Harmonify%20v6.md)).

## Rozstrzygnięcia

**F6.1 — kolejkuje `LibraryOverlayService.upsertOverlay`, nie miejsca wywołania.** Łapie wszystkich
trzech dzisiejszych pisarzy naraz i czwartego, który się pojawi. Wariant „w miejscach wywołania" już
raz zawiódł — wejście do kolejki było w miejscu wywołania i migracja na Navidrome je zgubiła.

**F6.2 — uzgodnienie w `startupSync`, nie jednorazowa migracja Dexie.** Zamienia „naprawiliśmy
przeszłość" na „ten rozjazd nie może trwać dłużej niż do następnego uruchomienia", a `startupSync`
istnieje i już dziś jest wołane z `main.ts:17`.

**F6.3 — pobieranie dla puli na ekranie setupu plus licznik, ale bez blokowania „Play!".**
Podglądy pobierają się w tle od wyboru źródeł, ekran pokazuje, ile jest gotowych i ile padło.
Twardego gate'a nie ma świadomie: przy `DELAY_BETWEEN_REQUESTS_MS = 200` pula 200 utworów
z okładkami to ~40 s zablokowanego przycisku, a nieudany URL blokowałby go w nieskończoność.

**F6.4 — licznik z F6.3 plus przycisk ponowienia w dialogu nakładki**, podpięty pod istniejące
`retryPreview`, i wreszcie odczytany `status` z `useLinkPreview`. Po tej fazie `retryPreview` jest
jedynym wyjściem z rekordu, który wyczerpał `MAX_RETRIES` — bez przycisku taki URL byłby martwy do
końca życia bazy. Kolumna w tabeli utworów zostaje poza zakresem.

**F6.5 — kasowanie osieroconych rekordów wchodzi, przy tym samym skanie co F6.2.** Z jednym
świadomym wyjątkiem: `previewImageUrl` trzymają **cztery** tabele — `trackOverlays`, `gameResults`
(`rounds[]`), `localGames` (`rounds[]` + `navidromeTracks`) i `tracks` starej biblioteki. Zbiór
„jeszcze wskazywanych" liczy trzy pierwsze, `tracks` **nie**.
**Konsekwencja, przyjęta świadomie:** miniatura w `src/pages/library/components/TrackRow.vue` znika
po pierwszym starcie dla utworów starej biblioteki; wraca ponownym importem CSV tamtego slice'a.

## Fazy realizacji

### A. `processQueue` domiela pracę dopisaną w trakcie drenażu

Plik: `src/services/link-preview.ts`

- Dodać `let queuedWhileRunning = false`. Wywołanie, które zastaje `isRunning`, ustawia flagę
  zamiast po prostu wyjść.
- Zamknąć zbieranie snapshotu (`pending` + `retryable`) i drenaż w
  `do { queuedWhileRunning = false; … } while (queuedWhileRunning)`.
- **Argument o zakończeniu, do zapisania w komentarzu:** JS jest jednowątkowy i między `while`
  a `finally { isRunning = false }` nie ma `await`, więc zapis nie może się wcisnąć w tę szczelinę.
  Dodatkowo drenaż trzyma `const attempted = new Set<string>()` i odfiltrowuje z każdego kolejnego
  snapshotu URL-e już próbowane w tym przebiegu — rekord, którego `update` po nieudanym pobraniu sam
  zawiedzie, zostałby w `pending` i bez tego zabezpieczenia kręciłby pętlę w nieskończoność.

Test w `src/services/__tests__/link-preview.spec.ts` (plik istnieje, ma wzorzec
`vi.stubGlobal('fetch', …)` i czyszczenie `db.linkPreviews` w `beforeEach`): praca dopisana
**w trakcie** drenażu ląduje jako `fetched` w tym samym przebiegu — mock `fetch`, który przy
pierwszym wywołaniu dopisuje drugi rekord i woła `processQueue()` (to wywołanie musi wyjść przez
`isRunning`), a asercja sprawdza oba URL-e po jednym `await processQueue()`.

### B. `startupSync` uzgadnia bazę podglądów i sprząta sieroty

Pliki: `src/services/link-preview.ts`, `src/main.ts`

- Prywatne `collectReferencedUrls(): Promise<Set<string>>` — czyta przez `.each(...)` (jak
  `listCustomFieldNames` w `libraryOverlay.ts`, bo interesują tylko URL-e, nie wiersze):
  `db.trackOverlays` → `previewImageUrl`, `db.gameResults` → `rounds[].previewImageUrl`,
  `db.localGames` → `rounds[].previewImageUrl` oraz `Object.values(navidromeTracks ?? {})`.
  **Świadomie bez `db.tracks`** — komentarz ma to nazwać, żeby nie wyglądało na przeoczenie.
- `startupSync` staje się `async`: dosypuje `ensurePreviewRecord` dla każdego URL-a ze zbioru,
  kasuje `bulkDelete` te klucze `db.linkPreviews`, których w zbiorze nie ma, i na koniec woła
  `processQueue()` (bez `await`, jak dziś).
- **`link-preview.ts` nie może importować `libraryOverlay.ts`** — Faza C dokłada import w drugą
  stronę, więc `db.trackOverlays` czytamy bezpośrednio.
- `src/main.ts:17` — wołanie zostaje fire-and-forget, żeby nie blokować montowania, ale z `.catch()`
  i `console.error` zamiast `void`: cicha unhandled rejection przy starcie to dokładnie ta klasa
  niewidocznej awarii, którą ta faza likwiduje. Toast na starcie byłby przesadą, log wystarczy.

Testy: rekord powstaje dla URL-a z nakładki; rekord, na który nie wskazuje nic, znika; rekord
trzymany wyłącznie przez `gameResults` przeżywa.

### C. Zapis nakładki kolejkuje podgląd

Plik: `src/services/libraryOverlay.ts`

`upsertOverlay` po `db.trackOverlays.put(...)` kolejkuje URL **z zapisanego wiersza**, nie z `patch`.
Funkcja scala `previewImageUrl: existing?.previewImageUrl` i dopiero potem rozwija `...patch`, więc
efektywna wartość to `patch.previewImageUrl ?? existing?.previewImageUrl`. Patrzenie na sam `patch`
sprawiłoby, że `toggleEnabled` z `NavidromeTrackTable.vue:102` nie kolejkuje — a to jeden z trzech
pisarzy, których F6.1 miało złapać. Kolejkowanie wartości efektywnej jest idempotentne, bo
`ensurePreviewRecord` wychodzi wcześnie na istniejącym rekordzie.

Implementacyjnie: wyciągnąć składany obiekt do `const row`, `put(row)`, potem
`if (row.previewImageUrl) await triggerForUrls([row.previewImageUrl])`. Import bezpośredni
z `./link-preview`, nie przez barrel `@/services`.

`setCustomField` zostaje bez zmian — pisze ten sam URL, który `upsertOverlay` już zakolejkował
w tym samym imporcie.

Testy w `src/services/__tests__/libraryOverlay.spec.ts` (z zaślepionym `fetch`): zapis nakładki
z `previewImageUrl` tworzy rekord `pending`; przełączenie samego `enabled` na nakładce, która URL
już ma, też go kolejkuje.

### D. Dialog nakładki pokazuje stan podglądu i pozwala ponowić

Plik: `src/pages/navidrome/components/NavidromeTrackOverlayDialog.vue`

- `const { blobUrl, status } = useLinkPreview(computed(() => previewImageUrl.value.trim() || undefined))`
  — pierwszy konsument, który odczytuje `status`.
- Podgląd renderuje `blobUrl ?? previewImageUrl` — surowy `<img>` zostaje jako podgląd na żywo przy
  wpisywaniu, ale gdy blob istnieje, prowadzący widzi dokładnie to, co zobaczy w rundzie.
- Linijka stanu pod polem URL: brak rekordu → „Preview will be fetched when you save."; `pending`
  → „Fetching preview…"; `fetched` → „Preview ready"; `error` → tekst `text-destructive` plus
  przycisk „Retry" wołający `LinkPreviewService.retryPreview(url)`.

### E. Ekran setupu pobiera podglądy dla puli i pokazuje licznik

Pliki: `src/composables/usePreviewCoverage.ts` (nowy),
`src/pages/local/setup/LocalSetupView.vue`,
`src/pages/local/setup/components/LocalGameSettingsForm.vue`

- Nowy composable `usePreviewCoverage(urls: Ref<string[]>)` na `useLiveQuery`, zwracający
  `{ total, ready, pending, failed }`. `liveQuery` daje aktualizację licznika w miarę, jak bloby
  lądują — bez pollingu. Liczy przez `where('status').equals(…).primaryKeys()` na indeksowanym
  `status` i przecięcie ze zbiorem URL-i, **nie** przez `bulkGet(urls)`: `bulkGet` materializuje
  całe wiersze razem z `imageBlob`, czyli dziesiątki MB przy każdej ponownej subskrypcji, tylko po
  to, żeby zredukować je do czterech liczb. Brak wiersza liczy się jako `pending` (szczelina między
  `triggerForUrls` a jego zapisem), a `total` liczy URL-e unikalne.
- `LocalSetupView.vue`: `previewUrls` = odduplikowane `previewImageUrl` z `limitedPool` (to, co gra
  faktycznie rozda, ta sama podstawa co raport pokrycia); `watch` na `previewUrls` woła
  `triggerForUrls` fire-and-forget; wynik `usePreviewCoverage` idzie propem do formularza.
- `LocalGameSettingsForm.vue`: linijka obok istniejących komunikatów o puli (`poolBeforeLimits →
  totalTracks`), więc widoczna **w obu trybach gry**, nie tylko w `CoverageReport` trybu kategorii:
  `pending > 0` → muted „Fetching cover previews… N of M ready"; `failed > 0` → `text-destructive`
  z `TriangleAlert` i informacją, że te URL-e trzeba poprawić w bibliotece. Nic, gdy `total === 0`
  albo wszystko gotowe.
- `canStart` i `startButtonText` **bez zmian** — licznik informuje, nie blokuje.

## Weryfikacja

Automatycznie, z `harmonify-frontend/`:

- `pnpm lint:fix`
- `pnpm type-check`
- `pnpm vitest run` — w tym nowe testy: domielanie kolejki (A), uzgodnienie i sieroty (B),
  kolejkowanie przy zapisie (C)

Ręcznie, przy podłączonym Navidrome:

1. Biblioteka → utwór → ołówek → wpisz URL okładki → Save. Rekord ma powstać od razu, bez restartu.
2. Zacznij grę na albumie z tym utworem — obrazek ma być w rundzie i w podsumowaniu rundy.
3. Import CSV nakładki z kolumną `previewImageUrl` na ≥ 20 wierszach — po imporcie **wszystkie**
   mają `status: 'fetched'`, nie tylko pierwsza partia.
4. Wpisz celowo zepsuty URL → dialog pokazuje błąd po wyczerpaniu prób i „Retry" go wznawia;
   ekran setupu liczy go jako nieudany.
5. Restart aplikacji na bazie z nakładkami sprzed tej fazy — podglądy pojawiają się same.

## Kryterium odbioru

Wpisanie URL-a okładki w nakładce utworu Navidrome sprawia, że **ten obrazek pojawia się w rundzie
i w podsumowaniu rundy**, bez restartu aplikacji. Import CSV nakładki z kolumną `previewImageUrl`
pobiera podglądy dla **wszystkich** wierszy, nie tylko dla tych sprzed pierwszego drenażu kolejki.
Nakładki zapisane przed tą fazą dostają podglądy bez ręcznej akcji.

**Drugie kryterium odbioru:** w podsystemie `linkPreviews` nie zostaje funkcja bez wołacza ani stan,
którego prowadzący nie może zobaczyć w momencie, w którym da się na niego zareagować.
