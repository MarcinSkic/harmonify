# Harmonify v6 — decyzje: silnik gry, multiplayer, dystrybucja

> Część [Harmonify v6](./Harmonify%20v6.md). Rozstrzyga sekcję „Silnik gry — gdzie żyje logika"
> i ustala ramy dla planu refaktoru (scalenie singleplayer i multiplayer). Data: 2026-11-20,
> aktualizacja: 2026-12-25 (kategorie wielowymiarowe, S12).
> Tylko podjęte decyzje i uzasadnienia tam, gdzie powód nie jest oczywisty.

---

## 0. Decyzje

| # | Decyzja | Wybór |
|---|---|---|
| S1 | Język i miejsce silnika | **Teraz: TS, wydzielony moduł** poza slice'ami, bez Vue, Pinii i Dexie. **Docelowo: Rust** — crate kompilowany do WASM (web i webview Tauri) i natywnie (serwer multiplayer). Port poza zakresem bieżącego refaktoru |
| S2 | Kto rozstrzyga w multiplayerze | **Docelowo serwer** (silnik po stronie `harmonify-api`). Etap przejściowy dopuszczalny, jeśli prostszy: silnik u klienta hosta, serwer przekazuje wiadomości, pilnuje czasu i punktacji |
| S3 | Singleplayer a backend | **Samowystarczalny** — w Tauri i w wersji webowej działa bez serwera gry. Połączenie z serwerem tylko na żądanie („bring your own backend"): multiplayer i komentarze widzów |
| S4 | Zapis stanu | **Silnik nie narzuca sposobu zapisu.** Stan przechodzi przez interfejs repozytorium: web — IndexedDB, Tauri — SQLite |
| S5 | Dystrybucja standalone | **Tauri** zastąpi mini serwer ASP.NET Core. Windows i Linux; macOS poza zakresem (brak możliwości testowania) |
| S6 | Kolejność | **Najpierw refaktor i scalenie** na dzisiejszym sposobie uruchamiania frontu (Vite / mini serwer). Implementacja Tauri — osobny etap po nim |
| S7 | Spotify | **Usuwamy w całości** razem ze starą biblioteką (`/library`, `db.tracks`); Navidrome jest jedynym źródłem muzyki, także w multiplayerze |
| S8 | Komentarze widzów | Przez hostowany `harmonify-api` (WebSocket), także w singleplayerze |
| S9 | Format multiplayera | **Singleplayer ze zdalnymi graczami**: prowadzący, drużyny, kategorie, muzyka gra u prowadzącego. Punktacja z czasu, sposób odpowiadania (podpowiedzi / pole otwarte) i odtwarzanie u graczy dochodzą z czasem jako opcje gry |
| S9a | Gracz w pokoju | Wchodzi jako **widz** i może nim zostać. Może założyć drużynę albo dołączyć do istniejącej; prowadzący też zakłada drużyny |
| S9b | Odpowiedzi | Gracz wpisuje odpowiedź w otwarte pole, prowadzący widzi odpowiedzi i sam przyznaje punkty. Z drużyny przyjmowana jest **pierwsza** odpowiedź, kolejne są odrzucane, a pozostali członkowie drużyny mają od razu zablokowane pole |
| S9c | Przejęcie w pokoju | Prowadzący wybiera przed grą, czy gracze odpowiadają z telefonów (domyślnie), czy na głos; na głos obowiązują zasady gry lokalnej, z kołem i połową punktów. Z telefonów: wszystkie drużyny odpowiadają **jednocześnie**; przejęcie zostaje regułą punktową bez koła — prowadzący widzi odpowiedzi w kolejności nadejścia i przyznaje punkty. Drużyny spoza tury dostają ustawiany **procent punktów rundy (wybranej kombinacji kategorii), domyślnie 25%** (żeby najmocniejsza drużyna nie budowała przewagi na cudzych turach). Próg klasyfikacji `takeover` w wyniku rundy liczy się od tego ustawienia, nie od stałej połowy. Przejęcie sekwencyjne jak w singleplayerze — opcja na później (§8) |
| S10 | Baza lokalna | **Świeży start**: nowa baza IndexedDB bez migracji i bez typów utrzymywanych dla gier sprzed v5. Utrata niedokończonych gier zaakceptowana |
| S11 | Kolejność prac | refaktor i scalenie → port silnika do Rusta. Redesign systemu kategorii nie jest osobnym etapem: wymiary i punkty bazowe weszły na `main`, reszta (S12) wchodzi w Fazie 1 refaktoru |
| S12 | Kategorie a zestawy | **Zestaw jest właścicielem kategorii**: pełny konkurs z własnymi kategoriami, mnożnikami i ustawieniami gry, w jednym pliku JSON. Nie ma wspólnej listy kategorii — kategoria ma sens tylko w kontekście konkursu i jego playlisty. Koszt: poprawka nie rozchodzi się między zestawami; zamiast tego kategorię można skopiować |

---

## 1. Stan wyjściowy, który ustawia te decyzje

- **W C# nie ma silnika do zachowania.** `harmonify-api` (.NET 8, ~1,9 tys. linii) to WebSockety,
  timery rund, pauzy i reconnecty. Logika gry ogranicza się do `GameHelper.DrawTracksRandomly`
  (losowanie z listy przysłanej przez klienta) i `GameHelper.GetRoundResult` (punktacja za czas
  i dopasowanie stringa `"tytuł - artyści - album"`). `Track` ma kształt Spotify. Kategorii,
  Navidrome, deduplikacji i minimalnej odległości tam nie ma.
- **Reguły istnieją wyłącznie w TS** — `src/lib/` (`categoryPredicate`, `categoryCoverage`,
  `valuesLimitations`, `minDistance`) i `src/pages/local/engine/` — razem z testami, które są ich
  wykonywalną specyfikacją (§5.1 planu v5).

Każdy wariant „silnik poza TS" jest więc **przepisaniem reguł**, nie zachowaniem istniejącego kodu.

---

## 2. S1 — dlaczego Rust docelowo, a TS teraz

Silnik musi docelowo działać w trzech miejscach: w przeglądarce (wersja webowa bez backendu, S3),
w aplikacji Tauri (singleplayer samowystarczalny) i na serwerze multiplayer (S2).

**Dlaczego Rust, a nie C#:**

- Rust i tak wchodzi do projektu jako powłoka Tauri. C# oznaczałby trzy języki (TS, C#, Rust).
- Rust kompiluje się do lekkiego WASM (rząd setek kB). C# w przeglądarce wymaga runtime'u .NET
  WASM (kilka MB), a w Tauri — sidecara (+30–70 MB, drugi proces) albo NativeAOT + FFI
  (serializacja przez C ABI, brak cross-kompilacji między systemami).
- Ten sam crate obsłuży serwer, gdy `harmonify-api` zostanie przepisany.

**Dlaczego nie teraz:** pierwsza wersja Tauri i wersja webowa potrzebują silnika wyłącznie po
stronie klienta, a tam TS działa bez przepisywania. Rust zaczyna się zwracać dopiero wtedy, gdy
te same reguły musi wykonać serwer — to faza multiplayer. Zakres v6 (scalenie, system kategorii,
komentarze, Tauri) jest duży i nie dokładamy do niego portu silnika.

**Co z tego wynika dla refaktoru:**

- Silnik zostaje wydzielony jako samodzielny moduł TS z wąskim API: czyste funkcje, stan na
  wejściu i na wyjściu, zero zależności od Vue, Pinii i Dexie. Źródło losowości przychodzi
  parametrem — dziś `createPool` woła `Math.random()`, a `createCategoryPool`
  i `combinationCandidates` wołają `shuffle` w środku — żeby testy były deterministyczne i dały się powtórzyć na innej implementacji.
- Testy silnika pozostają specyfikacją, w dwóch warstwach:
  - **testy publicznego API modułu** — przy porcie do Rusta uruchamiane bez zmian na buildzie WASM
    przez cienki adapter; to one czynią port sprawdzalnym co do przypadku brzegowego;
  - **testy jednostkowe** funkcji wewnętrznych — mile widziane, przy porcie przepisywane na testy
    w Rust razem z kodem.
- Typy silnika pozostają schema-first w Zod. Przy porcie typy zaczną powstawać w Rust
  (serde/tsify) i obok Zod pojawi się drugie źródło prawdy — wtedy potrzebny będzie test
  kontraktu albo generowanie. To koszt portu, nie refaktoru.

---

## 3. S2 — serwer docelowo, etap przejściowy dopuszczalny

Docelowo serwer rozstrzyga o grze: jedna implementacja reguł dla wszystkich graczy, brak
możliwości oszukania z przeglądarki. Wymaga to reguł w języku serwera, czyli w praktyce portu
z S1 i przepisania `harmonify-api`.

Etap przejściowy — silnik u klienta hosta — pozwala dowieźć kategorie i Navidrome w multiplayerze
bez czekania na port: host wybiera utwór i wysyła go na serwer, serwer pilnuje czasu i punktacji,
a `harmonify-api` w C# zmienia się minimalnie. Koszt: host może oszukiwać, ale host i tak wybiera
playlistę. O tym, czy etap przejściowy jest potrzebny, decyduje plan fazy multiplayer.

Konsekwencja dla refaktoru: API silnika musi dać się wywołać zarówno z orkiestratora singleplayer,
jak i z orkiestratora hosta w multiplayerze — bez założenia, że gra żyje w jednym store'ze.
Funkcje puli i wyboru (`createCategoryPool`, `pickFromCategories`, `combinationPoints`,
`blockedCombinationKeys`, `pickRandom`, `selectByMinDistance`, `matchesCategory`) już mają ten kształt i się nie rozwidlają. Do silnika
przechodzi natomiast to, co dziś żyje poza nim: przygotowanie puli gry (`shuffle` →
`applyValuesLimitations` → pula) wykonywane dziś w `LocalSetupView.vue` oraz start gry i zagranie
kombinacji wymiarów wykonywane w `localGame.ts` — host w multiplayerze musiałby je powtórzyć, więc
stają się funkcjami silnika.

---

## 4. S4 — zapis stanu

Silnik nie zna sposobu zapisu. Orkiestrator woła silnik, a wynik zapisuje przez interfejs
repozytorium z dwiema implementacjami: Dexie (web) i SQLite (Tauri, w etapie Tauri).

Do uwzględnienia przy projektowaniu interfejsu: reaktywność `useLiveQuery` pochodzi z Dexie
(`liveQuery`). Implementacja SQLite musi sama powiadamiać o zmianach, więc interfejs nie może
zakładać Dexie pod spodem.

Przejście na Tauri zmienia origin, więc stara baza IndexedDB z mini serwera
(`http://localhost:37450`) nie będzie widoczna. Zgodnie ze „świeżym startem" v6 nie migrujemy jej:
źródłem prawdy są pliki JSON/CSV (konkursy, nakładka), które przechodzą przez eksport
i import.

---

## 5. S5–S6 — Tauri

Refaktor idzie na dzisiejszym sposobie uruchamiania frontu. Tauri jest osobnym etapem, przed
którym trzeba rozstrzygnąć prototypem:

| # | Do sprawdzenia | Dlaczego istotne |
|---|---|---|
| T1 | Origin webview per OS (Windows: `http://tauri.localhost`?, Linux: `tauri://localhost`?) i czy `fetch` oraz `<audio src>` z range requests do Navidrome na `http://localhost:4533` działają na obu | `localhost` powinien być wyjątkiem od mixed content, ale nie jest potwierdzone, że WebKitGTK stosuje go z własnego schematu Tauri. Gdyby nie — potrzebne proxy streamingu w Rust |
| T2 | `useHttpsScheme` na Windows | zmiana później zmienia origin i osieroca IndexedDB/stan — trzeba przypiąć od pierwszego dnia |
| T3 | Kodeki audio na Linuksie (WebKitGTK + GStreamer) | mp3/flac mogą wymagać wtyczek; alternatywa — transkodowanie w Navidrome |
| T4 | Build Windows i Linux | dziś oba cele budują się z jednej maszyny; dla Tauri do ustalenia: natywnie per OS czy matryca CI |
| T5 | Następca `/api/linkPreview` | patrz §6 |

Navidrome: w Tauri lokalny `http://localhost:4533`, w wersji webowej serwer po `https://` —
w żadnym z tych układów nie ma mixed content.

---

## 6. Następca `/api/linkPreview` — otwarte do etapu Tauri

Front woła proxy w jednym miejscu: `src/services/link-preview.ts`, `processQueue`, ścieżką
względną `/api/linkPreview?url=…`. W Tauri ścieżka względna trafia w protokół assetów webview,
więc ktoś musi ją obsłużyć. Do wyboru przy implementacji Tauri:

| Wariant | Opis | Kontrakt |
|---|---|---|
| Ta sama ścieżka, inna baza | Tauri rejestruje własny schemat URI, handler w Rust odpowiada tymi samymi statusami, `{ error }` i `Cache-Control` co dziś. Front różni się jedną stałą — bazą URL. Do sprawdzenia: URL schematu różni się per OS, a żądanie jest cross-origin, więc odpowiedź potrzebuje nagłówków CORS | jeden kontrakt HTTP (ścieżka, parametry, błędy), ten sam test dymny na obu celach |
| Wspólny interfejs, dwie implementacje | `fetchPreviewImage(url)`: web woła `/api/linkPreview`, Tauri pobiera obrazek bezpośrednio przez `@tauri-apps/plugin-http` (bez CORS) | kontrakt HTTP tylko po stronie webu; po stronie Tauri kontrakt interfejsu |

Do tego czasu obowiązuje zasada z `harmonify-standalone/CLAUDE.md`: obie dzisiejsze implementacje
(serverless i mini serwer) to jeden kontrakt i zmieniają się razem. Refaktor nie zmienia
`link-preview.ts` poza tym, czego wymaga scalenie.

---

## 7. S9 — odtwarzanie u graczy (później, jako opcja)

Na start muzyka gra wyłącznie u prowadzącego. Odtwarzanie na telefonach graczy wymaga, żeby każdy
z nich dosięgnął Navidrome bez przejmowania poświadczeń prowadzącego. Rozważane drogi:

| Droga | Na czym polega | Do sprawdzenia |
|---|---|---|
| Konto konkursowe | osobne konto Navidrome z dostępem tylko do playlisty konkursowej; wyciek jego poświadczeń nic nie kosztuje | czy Navidrome pozwala ograniczyć konto do jednej playlisty (biblioteki per użytkownik) |
| Konta uczestników | znajomi dostają własne konta; przed startem pokój weryfikuje, że każdy uczestnik ma dostęp do potrzebnych utworów | sposób weryfikacji bez przesyłania poświadczeń przez serwer gry |
| Udostępnienia Navidrome | playlista konkursowa udostępniona przez share; gracze dostają linki niewymagające poświadczeń; przed startem weryfikacja, że wszystkie źródła są udostępnione | czy API wystawia share i strumień per utwór (Subsonic `createShare`/`getShares`, wymaga włączonego sharingu) |

---

## 8. Multiplayer — do dodania później

| Co | Opis |
|---|---|
| Wybór kategorii z telefonu | drużyna na swojej turze głosuje z telefonów na kategorię w każdym wymiarze (albo „Random" w opcjonalnym), prowadzący zatwierdza finalny wybór |
| Przejęcie sekwencyjne | najpierw odpowiada tylko drużyna z turą, po błędzie prowadzący odblokowuje pozostałe; wymaga wiadomości o odblokowaniu |
| Punktacja z czasu, odpowiedzi przez podpowiedzi, odtwarzanie u graczy | opcje gry (S9, §7) |

Między usunięciem Spotify a multiplayerem na Navidrome multiplayer po prostu nie działa — wejście
z Home nie jest ukrywane, bo standalone i tak uruchamiany jest lokalnie.
