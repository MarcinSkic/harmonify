# Harmonify v5 — plan implementacji (high level)

> Dokument wykonawczy do [Harmonify v5.md](./Harmonify%20v5.md). Opisuje **co** dowozimy i **w jakiej
> kolejności**, w podziale na fazy o wartości biznesowej. Nie jest planem technicznym per-plik.
> Data: 2026-08-26. Spłaszczony z wersji Q&A — zostały tylko podjęte decyzje i uzasadnienia tam,
> gdzie powód nie jest oczywisty.

---

## 0. Decyzje bramkowe

| # | Decyzja | Wybór |
|---|---|---|
| D0 | Los `harmonify-standalone` | Companion — zakładamy działający Navidrome u użytkownika. Standalone nadal wozi **mini serwer web**, ale wyłącznie do serwowania frontu i proxy podglądów |
| D1 | Model kategorii | Wariant 1 — kategorie globalne na wartościach metadanych + raport pokrycia |
| D2 | Zakres v5 vs Spotify/multiplayer | Slice `/game` + Spotify **zamrożone** (bez nowych feature'ów); cała praca v5 w `/local` + Navidrome |
| D3 | Model danych biblioteki | Navidrome jedynym źródłem prawdy dla metadanych (na żywo, bez trwałego importu); **snapshot puli kandydatów zamrożony per gra** — patrz §3 |
| D4 | Co hostuje SPA | Dwa cele wydania: (1) hostowana — SPA + funkcja serverless proxy; (2) standalone — mini serwer web z wbudowanym frontem i tym samym proxy |
| D5 | Semantyka deduplikacji | Kolejność losowa, limit globalny na pulę gry (przed przypisaniem do kategorii), brak wartości = poza limitem, utwór obciąża wszystkie swoje wartości (`multiValue`) — patrz §4.3 |

### Kontekst v6 — wiążące ograniczenie projektowe

[Harmonify v6.md](./Harmonify%20v6.md) zapowiada, że multiplayer dostanie tryb kategorii i wsparcie
Navidrome, a singleplayer i multiplayer zostaną scalone. V6 najprawdopodobniej **przepisze** silnik
gry (a nie przeniesie kod) — rozważane jest trzymanie logiki po stronie serwera WebSocket, np. jako
biblioteka C#. Dlatego:

> **Reguły kategorii, deduplikacji i losowania muszą powstać jako czyste funkcje na zwykłych
> strukturach danych — poza slice'em `/local`, poza Vue, poza IndexedDB — i muszą być opisane testami.**
> Cel: żeby zachowanie dało się jednoznacznie odtworzyć w innym języku, nie żeby kod dało się
> re-użyć. Rozwinięcie w §5.1. Zamrożenie Spotify (D2) nie zwalnia z tego wymogu.

---

## 1. Fakty o Navidrome

| Fakt | Znaczenie dla nas |
|---|---|
| Custom tagi (`Tags.<nazwa>.Aliases/Type/Split/MaxLength`) wymagają pełnego skanu | `grouping`, `work`, `popularity` da się wprowadzić bez modyfikacji Navidrome |
| `/api/song` (natywne) zwraca mapę wszystkich tagów utworu, w tym custom | jedyna droga do custom tagów |
| `mediaFileFilter()` rejestruje każdy tag jako filtr; `/api/tag` listuje (nazwa, wartość) → id | filtrowanie po custom tagu server-side: `/api/song?grouping=<tagId>` |
| Smart Playlisty `.nsp` mają gramatykę predykatów (`all`/`any` + `is/isNot/gt/lt/contains/inTheRange/isMissing/isPresent`) | warto się do niej upodobnić (§4.1) |
| CORS: `AllowedOrigins: ["*"]`, nagłówki eksponowane | SPA z innego origin może rozmawiać z Navidrome bezpośrednio |
| Logowanie `POST /auth/login` → JWT w `x-nd-authorization` | prosty model auth |
| Tagi są wielowartościowe (mapa nazwa → lista); `Split` rozbija po separatorach | wpływ na semantykę limitów §4.3 |

**Fakty niewygodne:**

1. **Natywne API jest oficjalnie niestabilne i nieudokumentowane** (może się zmienić z nowym UI).
   Stabilne Subsonic/OpenSubsonic nie wystawia custom tagów, więc natywnego API nie da się uniknąć —
   custom tagi to serce v5. Konsekwencja: aktualizacja Navidrome może zepsuć Harmonify. Mitygacja:
   izolacja w jednym module (Faza 0) + przypięta przetestowana wersja w dokumentacji.

2. **`PID` utworu ma `json:"-"` — niewystawiony przez API; `song.id` nie jest PID-em.**

   | Byt | Czym jest | Stabilność |
   |---|---|---|
   | `PID` utworu | deterministyczny hash pól z `PID.Track` | stabilny, ale **niedostępny przez API** |
   | `song.id` | losowy identyfikator nadany przy pierwszym skanie | stabilny w obrębie jednej instancji (rescan dopasowuje po PID), **losowy między instancjami** |
   | `album.id` | PID albumu | deterministyczny z tagów w obrębie instancji (zmierzone: 1411 grup po `mbzAlbumId`, żadna nie rozpada się na dwa `albumId`); **identyczność między instancjami nie jest potwierdzona** — patrz [Faza 4.5](./Harmonify%20v5%20—%20Faza%204.5.md) §4 |
   | `musicBrainzId` | MBID nagrania z pliku | najwyższa stabilność; wystawiony przez stabilne Subsonic |

   **Dlaczego to tak zaprojektowano** (żeby nie szukać nieistniejącego obejścia): PID to klucz
   *dopasowujący* plik do wiersza bazy przy skanie — z założenia zmienny (przeliczany po
   przetagowaniu). Gdyby `song.id` był PID-em, przetagowanie zmieniałoby klucz główny i odpinało
   gwiazdki/oceny/playlisty — dokładnie to, czemu PID ma zapobiegać. Losowość `song.id` jest więc
   warunkiem działania PID-a, nie niedopatrzeniem. Stąd trzy rozłączne warstwy tożsamości:

   | Warstwa | Nośnik | Zmienna? |
   |---|---|---|
   | globalna (ta sama piosenka w różnych bazach) | `musicbrainz_trackid` | nie |
   | lokalna (ten wiersz w tej bazie, na zawsze) | `song.id` | nie |
   | rekoncyliacja (plik ↔ wiersz przy skanie) | `PID` | tak |

   Do PID-a doklejany jest `LibraryID`, więc nawet gdyby był wystawiony, nie byłby przenośny między
   instancjami. Jedynym przenośnym identyfikatorem jest MBID.

   → **Konsekwencja:** `song.id` nadaje się na klucz roboczy wewnątrz jednej instalacji, ale nigdy
   na klucz w pliku wymiany (CSV) ani w trwałym zapisie.

3. **Smart Playlisty są plikami `.nsp` na dysku serwera — nie da się ich tworzyć przez API.**
   Kategorii Harmonify nie zamienimy na Smart Playlisty z UI. Wymiana definicji w obie strony jest
   poza zakresem v5 — kategorie żyją wyłącznie po stronie Harmonify.

### 1.1 Stan biblioteki docelowej

- **97,1% utworów ma `musicbrainz_trackid`** (pomiar 2026-09-06: 4685 z 4826). Rozkład jest jednak
  nierówny i to on decyduje: w playliście konkursowej `Quizes/Games` MBID ma tylko **78,8%**
  (123 ze 156) — muzyka z gier w dużej części nie ma oficjalnego wydania, więc nie ma czego
  otagować. Konsekwencje dla klucza nakładki — [Faza 4.5](./Harmonify%20v5%20—%20Faza%204.5.md).
- **`albumId` ma 100% utworów** (4826/4826), także gameripy — klucz złożony ma się o co oprzeć.
- Biblioteka ma pełny, zadbany zestaw metadanych.
- Większość pozycji z anime i gier ma już wypełnione `work` i `grouping`.

Konsekwencje: (1) ryzyko osierocenia adnotacji przy zmianie tagów praktycznie znika, bo domyślny
`PID.Track` liczy się z MBID gdy jest obecny, więc zmiana tytułu/numeru/nazwy pliku nie zrywa
powiązania z `song.id`; (2) MBID jest realnym kandydatem na klucz CSV; (3) koszt otagowania jest
w dużej mierze już zapłacony — otwarte zostaje tylko pole `popularity`.

---

## 2. Czego Navidrome nie zrobi za nas

Navidrome przejmuje: skanowanie, metadane, tagi, okładki, playlisty, albumy, streaming z range
requests, auth — praktycznie 100% dzisiejszego `harmonify-music-server`.

Nie przechowa danych, które są wyłącznie grą:

| Dane Harmonify | Po migracji |
|---|---|
| `playbackRange` (wycinek utworu) | brak odpowiednika w Navidrome — nakładka lokalna |
| `previewImageUrl` | brak odpowiednika — nakładka lokalna |
| włączenie/wyłączenie utworu w playliście | brak odpowiednika — nakładka lokalna |
| `popularity` (ocena konkursowa) | nowe pole nakładki — świadomie **nie** trafia do tagów plików |
| definicje kategorii, zestawy, punktacja | pozostaje po naszej stronie |
| stan i historia gier | pozostaje po naszej stronie |

### 2.1 Proxy `linkPreview`

Stary serwer wystawia `GET /api/linkPreview?url=...` — anonimowe proxy obrazków, jedyny mechanizm
działania `previewImageUrl` (przeglądarka nie pobierze obrazka z obcej domeny do Bloba bez
pośrednika). Na nim stoi cały podsystem `linkPreviews` (kolejka ponowień, cache blobów).
**Navidrome nie proxuje dowolnych URL-i i nie będzie.**

**Rozstrzygnięcie: feature zostaje bez zmian, proxy przeżywa w dwóch postaciach.**

| Cel wydania | Kto serwuje SPA | Kto obsługuje `/api/linkPreview` |
|---|---|---|
| Hostowana | hosting web | funkcja serverless obok Spotify OAuth |
| Standalone | mini serwer web z wbudowanym frontem | ten sam mini serwer |

Frontend woła proxy ścieżką **względną**, więc oba cele działają bez żadnej zmiany po stronie frontu.
Podsystem `linkPreviews` zostaje nietknięty. Jedyne nowe zobowiązanie: **parytet obu implementacji**
(ścieżka, parametry, zachowanie przy błędach) — rozjazd objawi się jako „u mnie działa, u ciebie nie".

> **„Nietknięty" okazało się za mocnym słowem.** Podsystem faktycznie nie wymagał zmian w środku, ale
> jego **wejście** zostało po stronie starej biblioteki: na ścieżce Navidrome nikt nie kolejkuje URL-i,
> więc proxy — sprawne i z parytetem po Fazie 5 — nie jest przez nikogo wołane.
> Naprawa: [Faza 6](./Harmonify%20v5%20—%20Faza%206.md).

---

## 3. Model danych biblioteki (D3)

**Wariant: Navidrome jako jedyne źródło prawdy dla metadanych (na żywo) + snapshot per gra.**

1. **Navidrome jest jedynym źródłem prawdy.** Znika trwały import biblioteki do IndexedDB.
   Przeglądanie albumów/playlist i pokrycie kategorii idą na żywo przez API.
2. **Przy tworzeniu gry** materializujemy kandydatów wybranego albumu/playlisty (metadane + tagi),
   przepuszczamy przez deduplikację i **zapisujemy zamrożoną pulę w encji gry**. Gra od tego momentu
   nie zależy od stanu biblioteki (poza streamem audio).
3. **Nakładka lokalna** (`playbackRange`, `previewImageUrl`, wyłączenie, pola nakładki) żyje
   w IndexedDB, kluczowana po `musicBrainzId` z fallbackiem `albumId|discNumber|track|title` —
   tym samym kluczem co CSV — i jest *dołączana* do danych z API, nigdy ich nie duplikując.
   `song.id` to wyłącznie ulotny uchwyt w czasie działania, nigdy nie trafia do trwałego zapisu
   (jest losowy między instancjami). Harmonify **niczego nie zapisuje do Navidrome ani do plików**.

**Dlaczego snapshot per gra, a nie live ani pełny import:**

- Audio i tak zawsze leci live z Navidrome — „odporność na brak serwera" przy pełnym snapshocie
  metadanych byłaby iluzją, więc to nie jest argument za pełnym importem.
- Deduplikacja (Faza 3) z definicji wymaga metadanych całego zbioru kandydatów *przed* startem gry
  — materializacja i tak musi nastąpić, niezależnie od wyboru. Snapshot jest więc produktem
  ubocznym Fazy 3, nie dodatkowym kosztem.
- **Spójność w obrębie gry**: przerwana partia wznowiona po restarcie przeglądarki dostaje tę samą
  pulę, nawet jeśli w międzyczasie ktoś przeskanował bibliotekę. (Powtarzalność *między* sesjami
  nie jest wymagana — utwory mogą się powtarzać między edycjami, patrz §4.3.)
- Brak gadatliwości w rundzie: losowanie dynamiczne (Faza 4) działa na danych, które już ma, zamiast
  odpytywać Navidrome co rundę.
- Jedyny układ, w którym v6 może wstawić serwer gry między przeglądarkę a Navidrome bez przepisywania
  modelu danych (założenie, nie fakt — backend multiplayer nie jest sklonowany w tym workspace).

**Ryzyko do zaakceptowania — ograniczone.** Osierocenie nakładki przy zmianie tagów wchodzących
w `PID.Track` dotyczy wyłącznie utworów bez MBID — 2,9% biblioteki, ale 21% playlisty konkursowej
(§1.1), więc nie jest to margines tam, gdzie się gra. Klucz złożony `albumId|disc|track|title` niesie
te utwory (zmierzone: 141/141 unikalnych), a [Faza 4.5](./Harmonify%20v5%20—%20Faza%204.5.md)
domyka round-trip CSV i przenoszenie nakładki po uzupełnieniu MBID. Ekran „N adnotacji straciło
powiązanie" (Faza 1) zostaje jako tania siatka bezpieczeństwa, nie centralny mechanizm.

Nie powstaje byt „Zestaw konkursowy", nie zapisujemy seeda losowania, nie budujemy pamięci
międzygrowej. Snapshot to prywatne pole gry, nie samodzielna encja.

---

## 4. Model domenowy v5

### 4.1 Kategoria (wariant 1 — globalna, na metadanych)

Kategoria to **predykat na polach metadanych**, w gramatyce upodobnionej do Smart Playlist Navidrome
(`all`/`any` + `is`, `isNot`, `gt`, `lt`, `contains`, `inTheRange`, `isMissing`, `isPresent`):

```json
{
  "displayName": "Popularne Anime OP",
  "points": 10,
  "match": {
    "all": [
      { "is": { "grouping": "op" } },
      { "gt": { "popularity": 2 } }
    ]
  }
}
```

Dwie korzyści z tej zgodności: predykat liczy się lokalnie na zmaterializowanych kandydatach
(Fazy 2–4); ten sam predykat da się przetłumaczyć na filtr `/api/song` i policzyć pokrycie bez
ściągania wszystkich utworów.

#### 4.1.1 Predykat czyta z dwóch źródeł

`popularity` żyje w nakładce Harmonify, nie w tagach plików. Predykat ewaluuje się na sumie:
tagi z Navidrome (`work`, `grouping`, …) ∪ pola nakładki Harmonify (`popularity`, …).

**Pola nakładki są definiowalne przez użytkownika** — `popularity` to pierwszy wpis w rejestrze
pól (nazwa + typ), nie pole zaszyte w schemacie. Powód: aplikacja ma być używalna przez inne osoby,
każdy prowadzący ma inny pseudo-obiektywny wymiar oceny; pola zaszyte w schemacie oznaczałyby
migrację bazy przy każdym nowym pomyśle. Typ jest potrzebny, bo operatory nie są uniwersalne
(`gt`/`lt`/`inTheRange` — liczba; `contains`/`startsWith` — tekst). Przy kolizji nazw **nakładka
wygrywa** (jest bardziej lokalna i świadomie nadana); rejestr ostrzega przy definiowaniu pola
o nazwie zajętej przez tag Navidrome.

Efekt uboczny za darmo: skoro `valuesLimitations` (§4.3) operuje na tych samych polach, deduplikacja
działa też na polach nakładki bez dodatkowej pracy.

**Wpływ na CSV:** kolumny dynamiczne. Znane kolumny (`playbackRange`, `previewImageUrl`, `enabled`)
zachowują znaczenie, reszta mapowana wg rejestru pól. Zachowanie wobec kolumny spoza rejestru —
do zaprojektowania w Fazie 1.

**Ograniczenie do zaakceptowania:** push-down do `/api/song` działa tylko dla predykatów czysto
navidromowych — kategoria odwołująca się do `popularity` musi być liczona lokalnie (nie boli,
materializacja i tak zachodzi przed dedupem).

### 4.2 Raport pokrycia

Po wybraniu albumu/playlisty i zestawu kategorii Harmonify musi pokazać: ile utworów kwalifikuje
się do każdej kategorii; ile nie kwalifikuje się do żadnej; ile wpada do wielu naraz; ile odpadło
przez deduplikację i dlaczego (Faza 3); ostrzeżenie gdy kategoria ma za mało utworów na planowaną
liczbę rund. Dokument v5 wymaga tego wprost w wariancie 1, więc raport pokrycia zostaje w Fazie 2 —
poza zakresem v5 jest wyłącznie szczegółowy raport *odrzuceń* dedupu (patrz §4.3).

> Od Fazy 3 (deduplikacja globalna i przed przypisaniem do kategorii) liczby w raporcie są **po
> dedupie** — kategoria, która w Fazie 2 pokazywała 47 utworów, po włączeniu limitów pokaże mniej.
> To poprawne zachowanie, nie regres — warto to nazwać w UI.

### 4.3 Deduplikacja (`valuesLimitations`, bramka D5)

**Po co to jest** (istotne, bo zmienia sposób myślenia o mechanizmie): deduplikacja nie służy
pamięci międzysesyjnej ani unikaniu powtórek między edycjami — utwory mogą się powtarzać. Służy
temu, żeby **wzrost puli źródłowej nie psuł składu kategorii**: dorzucenie kompletnej dyskografii
jednego anime nie ma zamienić kategorię „Anime OP" w kategorię o tym jednym anime. To regulator
proporcji, nie filtr historii.

Rozstrzygnięcia:

- **Kolejność rozpatrywania: losowa, bez wag.** Deterministyczne cięcie przepuszczałoby zawsze te
  same utwory, więc powiększanie biblioteki nic by nie zmieniało w grze. Losowanie ważone przez
  `popularity` rozważone i odrzucone jako niepotrzebna komplikacja na tym etapie.
- **Zasięg limitu: globalny na całą pulę gry, przed przypisaniem do kategorii.** Chodzi o udział
  dzieła w grze, nie o skład pojedynczej kategorii (użycie sporadyczne: dorzucasz OP/ED/OST/IN
  z niszowej serii i nie chcesz, żeby zdominowała partię).

  Kolejność operacji w potoku:

  ```
  kandydaci z wybranych albumów/playlist
      → nakładka lokalna (wyłączone utwory odpadają)
      → valuesLimitations — globalnie na całej puli, kolejność losowa
      → przypisanie do kategorii (predykaty §4.1)
      → raport pokrycia (§4.2)
  ```

  **Konsekwencja do świadomego przyjęcia:** kategoria zdefiniowana wokół konkretnego dzieła
  (np. „Wszystko Madoka") razem z globalnym `selfLimit` na `work` sama sobie przeczy — dostanie
  co najwyżej tyle utworów, ile wynosi limit. Mechanizm ratunkowy (`exceptions`, per-wartość
  `selfLimit`) jest **świadomie poza zakresem pierwszej implementacji**. Do tego czasu: albo limit
  na `work`, albo kategoria po `work`, nie oba naraz.
- **Utwory bez wartości w polu: poza limitem.** Utwór bez taga `work` nie bierze udziału w limicie
  na `work`. Alternatywa („brak" jako wspólna klasa objęta limitem) ściąłby całą muzykę spoza anime
  i gier (która `work` nie ma) do wartości limitu — z przyczyny nieoczywistej dla prowadzącego.
  Sygnał informacyjny o pominiętych utworach — poza zakresem v5, razem z resztą raportowania
  ([Harmonify v6](./Harmonify%20v6.md)).
- **Tagi wielowartościowe: utwór obciąża WSZYSTKIE swoje wartości**, z przełącznikiem
  `multiValue: "all" | "first"` per pole (domyślnie `"all"`; `"first"` dla bibliotek z bałaganem
  w tagach lub agresywnym `Split`). Spójne z semantyką kategorii: predykat `is: {grouping: "op"}`
  pasuje, gdy którakolwiek wartość to `op`, więc naturalne jest, że taki utwór też zajmuje tam
  miejsce w limicie.

  Wariant „LUB" (utwór obciąża jedną wybraną wartość, maksymalizując liczbę wpuszczonych utworów)
  rozważony i odrzucony: **łamie obietnicę limitu** (crossover `work: [Madoka, Nanoha]` przy
  `selfLimit 3` na `work` wszedłby obciążając Nanohę → 4 utwory z Madoką przy limicie 3), **znosi
  diagnozowalność** („czemu ten utwór wypadł" nie ma odpowiedzi dającej się pokazać w UI), i
  **modeluje niewłaściwą rzecz** (wielowartościowe tagi wyrażają wielokrotność, nie niepewność).

`exceptions` są poza zakresem pierwszej implementacji, ale struktura danych i UI muszą je
przewidzieć, żeby dodanie ich w v5.x nie było migracją.

### 4.4 Minimalna odległość — osobny mechanizm

Drugi, niezależny mechanizm, działający w innym czasie niż deduplikacja:

| | Deduplikacja (`valuesLimitations`) | Minimalna odległość |
|---|---|---|
| Kiedy działa | raz, przed startem gry | w każdej rundzie |
| Co robi | zawęża pulę | wybiera kandydata z puli |
| Czego pilnuje | globalnej reprezentacji wartości | braku serii pod rząd |
| Zachowanie brzegowe | utwór wypada z puli | bierzemy „najdalszy" utwór |

Losowanie przestaje być listą wygenerowaną na starcie, a staje się decyzją podejmowaną w rundzie
(nie wiadomo z góry, które kategorie wybiorą gracze). **Interpretacja:** „dynamicznie" dotyczy
*wyboru* utworu, nie *pobierania danych* — kandydaci są zmaterializowani przy starcie gry (§3),
więc żadna runda nie odpytuje Navidrome.

**Licznik kategorii w UI: tylko „pozostałe w kategorii"** (liczba stabilna, malejąca o jeden na
rundę, jak dziś). Licznik „dostępne teraz" nie jest wystawiany. Dwie przyjęte konsekwencje: gracz
może wybrać kategorię z pokaźnym licznikiem, w której wszystko jest chwilowo zablokowane — silnik
sięgnie wtedy po utwór najdalszy bez widocznego uzasadnienia (silnik zwraca diagnostykę wyboru,
ale v5 nie daje jej powierzchni UI);
i odwrotnie, brak licznika „dostępne teraz" unika wycieku informacji o tym, co niedawno leciało.

---

## 5. Fazy

Każda faza kończy się czymś, co da się pokazać i z czego da się zagrać. Fazy 0–1 są sekwencyjne;
2, 3, 4 i 4.5 zależą od 1, ale są względem siebie niezależne — „4.5" mówi o kolejności wykonania,
nie o zależności od Fazy 4. Każda faza ma teraz własny plik — tu tylko wartość biznesowa i status,
po szczegóły patrz link.

| Faza | Wartość | Plik |
|---|---|---|
| 0 | Podłączam Harmonify do swojego Navidrome i widzę swoją bibliotekę | [Faza 0](./Harmonify%20v5%20—%20Faza%200.md) — zawiera też pełny plan techniczny per-plik |
| 1 | Wybieram dowolny album/playlistę z Navidrome i gram pełną partię w trybie losowym | [Faza 1](./Harmonify%20v5%20—%20Faza%201.md) |
| 2 | Definiuję kategorię jako warunek na metadanych i widzę pokrycie przed grą | [Faza 2](./Harmonify%20v5%20—%20Faza%202.md) |
| 3 | Powiększam bibliotekę, a kategorie nie puchną (deduplikacja) | [Faza 3](./Harmonify%20v5%20—%20Faza%203.md) |
| 4 | Gra pilnuje minimalnej odległości między utworami tego samego dzieła | [Faza 4](./Harmonify%20v5%20—%20Faza%204.md) |
| 4.5 | Nakładka utworów bez MBID (muzyka z gier) przeżywa round-trip przez CSV | [Faza 4.5](./Harmonify%20v5%20—%20Faza%204.5.md) |
| 5 | Wygaszenie `harmonify-music-server`, nowy kształt dystrybucji, wymiecenie rezydualności starej biblioteki | [Faza 5](./Harmonify%20v5%20—%20Faza%205.md) |
| 6 | Podgląd okładki wpisany w nakładce Navidrome pojawia się w rundzie | [Faza 6](./Harmonify%20v5%20—%20Faza%206.md) — znaleziona przy Fazie 5; „6" to faza v5, nie [v6](./Harmonify%20v6.md) |

Poza zakresem v5 i należą do [Harmonify v6](./Harmonify%20v6.md): wydzielenie silnika (konsekwencja
dla Faz 2–4 w §5.1) oraz onboarding i dokumentacja pierwszego uruchomienia — setup wizard, README,
CHANGELOG, ścieżka migracji. v5 dostarcza dokumentację per mechanizm w sekcjach „Dokumentacja"
Faz 0–3 i onboarding samego połączenia z Navidrome w Fazie 0.

---

### 5.1 Co to oznacza dla Faz 2–4

Skoro v6 prawdopodobnie przepisze silnik, a nie przeniesie kod, inwestowanie w v5 w ceremonię
wydzielania (osobny pakiet, publiczne API modułu, adaptery) byłoby pracą na wyrzucenie. Zmienia się
**cel** warunku architektonicznego, nie sam warunek:

| | Dawniej (zakładając ekstrakcję) | Teraz (zakładając przepisanie) |
|---|---|---|
| Po co logika poza Vue i Dexie | żeby v6 użył tego kodu | żeby v6 miał z czego czytać, co ten kod robi |
| Rola testów silnika | zabezpieczenie przed regresją przy przenoszeniu | wykonywalna specyfikacja dla implementacji w innym języku |
| Ile ceremonii w v5 | dużo (pakiet, API, adaptery) | minimum — czyste funkcje w plikach, bez zależności od frameworka |

Reguły kategorii, deduplikacji i minimalnej odległości mają być czystymi funkcjami na zwykłych
strukturach danych, opisanymi testami — nie żeby ktoś je zaimportował, ale żeby ktoś (Ty w C#, albo
model przepisujący to na serwer) mógł odtworzyć ich zachowanie co do przypadku brzegowego. Testy
z Fazy 3 i 4 są najcenniejszym artefaktem, jaki v5 zostawia v6.

---

## 6. Ryzyka

| Ryzyko | Wpływ | Mitygacja |
|---|---|---|
| Zmiana natywnego API Navidrome przy aktualizacji | gra przestaje działać | jeden moduł dostępu (Faza 0); detekcja wersji + ostrzeżenie; przypięta przetestowana wersja; degradacja do trybu losowego, gdy tagi niedostępne |
| Osierocenie danych lokalnych po zmianie `id` (PID) | ograniczone, ale nie marginalne (§1.1) | 97,1% biblioteki ma MBID i te utwory przeżywają re-tagowanie/przenoszenie plików; dla pozostałych (21% playlisty konkursowej) nośny jest klucz złożony `albumId\|disc\|track\|title` — 141/141 unikalnych w pomiarze — a [Faza 4.5](./Harmonify%20v5%20—%20Faza%204.5.md) domyka jego round-trip przez CSV i przenoszenie nakładki po uzupełnieniu MBID; ekran naprawczy zostaje jako siatka bezpieczeństwa |
| Koszt otagowania biblioteki | v5 bez `grouping`/`work`/`popularity` bezużyteczne | znacząco zmniejszone (§1.1) — `work`/`grouping` już w większości wypełnione; otwarte zostaje `popularity` |
| Utrata dzisiejszych bibliotek i historii przy migracji | utrata pracy użytkownika | zaakceptowane — CSV jest źródłem prawdy, nie IndexedDB; jedyne zabezpieczenie to eksport wyników do JSON przed wydaniem |
| Rozjazd dwóch implementacji proxy (serverless vs mini serwer) | „u mnie działa, u ciebie nie" | wspólny kontrakt ścieżki/parametrów/błędów; test dymny na obu celach przed wydaniem |
| Foldery przestają być playlistami | użytkownik nie odnajduje biblioteki po migracji | świadomie porzucone — przesiadka w pełni na albumy i playlisty ([Faza 0](./Harmonify%20v5%20—%20Faza%200.md)) |
| Rozjazd v5 i v6 (dwa światy: `/local` i `/game`) | podwójne utrzymanie do czasu v6 | zamrożenie `/game` (D2) + warunek architektoniczny dla silnika |
| Silnik v5 zostaje przepisany w v6 (świadomie) | logika gry powstaje dwa razy | §5.1 — minimum ceremonii w v5, maksimum testów |
| Semantyka deduplikacji zgadnięta źle | mechanizm robi coś innego, niż konkurs wymaga | bramka D5 zamknięta przed Fazą 3 (§4.3) + sygnał ilościowy jako narzędzie weryfikacji |

---

## 7. Odłożone, ale nieblokujące

Wszystkie bramki decyzyjne (D3, D4, D5) są zamknięte — żadna faza nie jest zablokowana pytaniem
biznesowym.

| Odłożone | Do kiedy | Gdzie opisane |
|---|---|---|
| Kształt raportowania (odrzucenia dedupu, pominięte utwory bez wartości) | poza zakresem v5 | [Harmonify v6](./Harmonify%20v6.md), „Raportowanie i diagnostyka silnika" |
| Zapisywanie raportu wraz z grą | jw. | jw. |
| Wyjątki (`exceptions`) w `valuesLimitations` | poza zakresem v5 | §4.3 |
| Runtime mini serwera (.NET vs lżejszy) | decyzja wykonawcza przy Fazie 5 | Faza 5 |
| Format CSV kategorii predykatowych (płaski / mini-składnia / JSON) | projekt w Fazie 2 | Faza 2 |
| Zachowanie CSV wobec kolumny spoza rejestru pól | projekt w Fazie 1 | §4.1.1 |
| Ekran naprawczy osieroconych adnotacji | nice-to-have, poza zakresem Fazy 1 | [Faza 1](./Harmonify%20v5%20—%20Faza%201.md) |
