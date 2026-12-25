# Harmonify v6

Dokument wymagań biznesowych wersji 6

## Obserwujący i komentarze

- Należy dodać możliwość dołączania jako widz który ma możliwość pisania komentarzy
  - Komentarze są widoczne co najmniej w sekcji odtwarzania utworów, nad resztą trzeba się zastanowić czy jest przestrzeń
  - Host gry ma możliwość wyłączenia sekcji komentarzy w razie nadużycia (nie ma sensu pisać bardziej skomplikowanej moderacji niż zwykły on/off)
  - Na ten moment tylko w trybie singleplayer i host na telefonie widzi tylko pole na wpisywanie komentarzy
  - Wykorzystać backend który teraz prowadzi grę w multiplayer, komentarze przez websockety
  - Walidacja front i backend na maksymalną liczbę znaków, brak pustych komentarzy, itp.

## Refaktoryzacja kodu

- Wyciągnąć wspólne komponenty
- Wyciągnąć wspólną logikę
- Podzielić pliki 300+ linijek na mniejsze elementy

## System kategorii

Rozstrzygnięte: zestaw jest właścicielem swoich kategorii (S12 w [decyzjach](./Harmonify%20v6%20—%20decyzje%20silnik%20i%20dystrybucja.md)), kroki 1.6–1.8 [planu refaktoru](./Harmonify%20v6%20—%20plan%20refaktoru%20i%20scalenia.md).

Zrobione na `main` (grudzień 2026): zestaw dzieli kategorie na wymiary, także opcjonalne z losowaniem ([4-nested-categories](./4-nested-categories.md), [5-optional-dimensions](./5-optional-dimensions.md)), a punkty bazowe należą do zestawu.

- Punkty kategorii są przypisane w zestawie: zestaw to pełnoprawny konkurs, ma punkty bazowe i własne kategorie z mnożnikami
- Kategorie należą do zestawu, nie ma wspólnej listy. Popularne anime OP to popularity == 3 && grouping is OP, ale odpalona na playliście gier złapie rzeczy totalnie nie będące anime (albo nie złapie nic), tylko w kontekście konkursu anime i jego playlisty ma ta nazwa sens
  - Kategorię można skopiować z innego zestawu, kopia jest niezależna
- Skoro zestaw ma być pełnym konkursem, to poza kategoriami i ich punktami powinien przechowywać też pozostałe ustawienia gry (długość odtwarzanego fragmentu, punkty bonusowe itd.)
  - To są wartości domyślne, a nie blokada: wczytują się tylko przy pierwszym wybraniu zestawu, potem gracz może je dowolnie nadpisać i jego zmiany nie są nadpisywane ponownie przez zestaw
  - Ustawienia jadą razem z zestawem w imporcie/eksporcie pełnego zestawu
- Import/eksport zestawu jako jednego pliku, z pełnymi definicjami kategorii w środku

## Scalenie singleplayer i multiplayer

Zadanie bardzo mocno powiązane z Refaktoryzacja kodu

W tym momencie tryby singleplayer i multiplayer żyją w dwóch odrębnych światach, należy uwspólnić ile się da komponentów i stworzyć abstrakcje pozwalające łatwo podmieniać różną logikę, a ile się da zachować wspólne.
Traktujemy ten punkt jako świeży start, usuwamy ile się da kodu który miał być jako most między trybami, albo migracje starych definicji indexeddb i tym podobne

### Potrzebne zmiany

- Multiplayer powinien wspierać tryb gry w kategorie
- Multiplayer powinien wspierać navidrome

## Silnik gry — gdzie żyje logika

W v5 świadomie **nie** wydzielamy silnika, bo tutaj i tak najpewniej dojdzie do **przepisania**,
a nie do przeniesienia kodu.

Do rozstrzygnięcia: czy cała logika gry (predykaty kategorii, deduplikacja `valuesLimitations`,
minimalna odległość, wybór kandydata w rundzie, punktacja) nie powinna zamieszkać **po stronie serwera
WebSocket** — tego samego, który prowadzi multiplayer i który w v6 dostaje jeszcze komentarze widzów.

Argumenty za trzymaniem logiki na serwerze:

- Scalenie singleplayer i multiplayer przestaje być problemem — obie ścieżki uderzają w tę samą
  implementację, zamiast utrzymywać dwie wersje reguł.
- Nie da się oszukać gry z poziomu przeglądarki (dziś w singleplayerze cała pula i losowanie żyją
  u klienta).
- Host na telefonie przestaje być wąskim gardłem.

Argumenty przeciw / koszty:

- Singleplayer przestaje działać bez serwera gry — dziś działa całkowicie lokalnie.
- Standalone musi ten serwer ze sobą wozić. Rozważana forma: **biblioteka C# bundlowana ze standalone**,
  żeby ten sam kod obsługiwał tryb lokalny (in-process) i multiplayer (przez WebSocket).
- Stan gry i biblioteka przenoszą się z IndexedDB na serwer — to zmiana modelu danych z v5 (§3 planu v5).

Co zostawia po sobie v5 jako materiał wejściowy:

- Reguły zaimplementowane jako czyste funkcje na zwykłych strukturach danych, bez Vue i bez IndexedDB.
- **Testy jednostkowe silnika jako wykonywalna specyfikacja** — to one opisują przypadki brzegowe
  (kolejność przy limitach, zasięg limitu, brakujące wartości pól, tagi wielowartościowe, zachowanie
  „weź najdalszy" przy wyczerpaniu kategorii), które implementacja w C# musi odtworzyć co do przypadku.

Decyzja o formie (biblioteka C# / osobny serwis / pozostawienie w TS) należy do v6 i powinna zapaść
**przed** scalaniem singleplayer i multiplayer, bo determinuje jego kształt.

## Onboarding i dokumentacja pierwszego uruchomienia

v5 zostawia dokumentację per mechanizm — każda z Faz 0–3 ma własną sekcję „Dokumentacja", a Faza 0
daje modal onboardingu i status połączenia na Home. Czego v5 świadomie **nie** daje: spinającego to
przewodnika dla kogoś z zewnątrz i kreatora, który prowadzi za rękę.

- **Setup wizard pierwszego uruchomienia** — podłączenie Navidrome, weryfikacja konfiguracji custom
  tagów, ostrzeżenie o brakujących tagach. Stoi na dwóch rzeczach z v5, które muszą już istnieć:
  module dostępu do Navidrome z Fazy 0 (połączenie, detekcja wersji, degradacja gdy tagi
  niedostępne) i rejestrze pól z Fazy 2 (§4.1.1 planu v5) — bo bez rejestru wizard nie ma czego
  weryfikować poza gołym `Tags.*` w konfiguracji serwera.
- **README i CHANGELOG** w kształcie odpowiadającym nowej dystrybucji (standalone bez skanera
  plików, muzyka z Navidrome).
- **Ścieżka migracji dla użytkowników starego standalone** — co się dzieje z ich biblioteką
  i historią. v5 przyjmuje utratę świadomie (CSV jest źródłem prawdy, jedyne zabezpieczenie to
  eksport wyników do JSON przed wydaniem — §6 planu v5); v6 ma to opisać, a nie tylko zaakceptować.

**Kryterium odbioru:** świeży użytkownik przechodzi od zera do rozegranej rundy
wyłącznie po dokumentacji, bez kontaktu z autorem.

## Raportowanie i diagnostyka silnika

v5 dowozi raport pokrycia (§4.2 planu v5, Faza 2) i sygnał ilościowy przy deduplikacji — „pula:
412 → 180 po limitach" — i na tym się zatrzymuje. Prowadzący widzi, **ile** wypadło, ale nie
**co** ani **dlaczego**. Propozycje na v6:

- **Szczegółowy raport odrzuceń deduplikacji** — co wypadło, przez którą regułę, z jaką wartością.
  Przy losowej kolejności cięcie jest za każdym razem inne, więc bez raportu jedynym sposobem
  sprawdzenia „czy reguły robią to, co chcę" są testy silnika i ta jedna liczba.
- **Decyzja, czy raport zapisuje się wraz z grą** — inaczej znika razem z ekranem startowym,
  a przy losowym cięciu nie da się go odtworzyć po fakcie.
- **Sygnał o utworach pominiętych przez brak wartości** — „limit na `work` pominął 340 utworów
  bez tej wartości". v5 świadomie trzyma utwory bez wartości poza limitem (§4.3 planu v5), co jest
  poprawne, ale niewidoczne. Ta sama powierzchnia UI co raport odrzuceń.
- **UI dla diagnostyki wyboru utworu** — „dlaczego akurat ten". Silnik v5 (Faza 4) zwraca już
  komplet danych (`score`, `fallback`, `limiting`, `eligibleCount`) i opisuje je testami; brakuje
  wyłącznie miejsca, w którym prowadzący to zobaczy. Bez tego sięgnięcie po utwór najdalszy przy
  wyczerpanej kategorii wygląda jak przypadek.

## Import CSV nakładki — rejestr pól customowych i UX importu

CSV powinno być elastyczne, eksport/import dowolnych kolumn przez nowy modal konfiguracyjny. Zmiana że eksportować możesz tylko album/playlistę, importować możesz globalnie, albo też per album/playlista

W v5 (Faza 1) `customFields` nakładki lokalnej to celowo nietypowane pary klucz→wartość, bez
żadnego rejestru — każda nierozpoznana kolumna CSV wpada tam automatycznie, appka nigdy nie
sprawdza, co się w nich znajduje (patrz plan Fazy 1, decyzja „popularity jako pole nakładki").
Typowany rejestr pól (nazwa + typ, wykorzystywany w predykatach kategorii) to §4.1.1 planu
głównego v5, odłożony do Fazy 2. Poniższe to UX, który ma sens dopiero, gdy taki rejestr istnieje:

- **Dialog przy imporcie CSV** pokazujący, ile z napotkanych pól customowych już występuje w
  bibliotece (na jakiejkolwiek liczbie utworów), a ile jest zupełnie nowych — żeby importujący
  widział, czy dorzuca duplikat pod inną nazwą (np. `Popularity` vs `popularity`) zanim to zrobi.
- Możliwość **wyboru, które pola z importowanego CSV faktycznie zaimportować**, a które
  zignorować — zamiast łykać wszystko bezkrytycznie (dziś: literówka w nagłówku = nowe,
  osobne pole na stałe).
- **Rejestr znanych nazw pól customowych trzymany trwale** (IndexedDB, ewentualnie
  wystarczy localStorage, jeśli ma być tylko listą nazw+typów bez wartości) — żeby dialog z
  punktu wyżej nie musiał przy każdym imporcie przelatywać całej biblioteki w poszukiwaniu, gdzie
  dane pole już występuje.
- **Opcja globalna**: czy nieznane pole customowe napotkane przy imporcie ma być domyślnie
  włączone (importuj automatycznie) czy wyłączone (wymagaj świadomego zaznaczenia w dialogu z
  punktu 1-2) — dla kogoś importującego duże, brudne arkusze wygodniej mieć jedno ustawienie niż
  klikać za każdym razem.

## Redesign UI

Aktualnie korzystanie z biblioteki jest bardzo nie intuicyjne i brakuje wielu QoL

- **Wyszukiwarka albumów/playlist w wyborze źródła gry** (`NavidromeGameSourcePicker` z v5 Fazy 1,
  `/local/setup`) — dziś to gołe siatki kafelków bez filtrowania, przy większej bibliotece
  Navidrome szukanie konkretnego albumu/playlisty robi się niewygodne.
  - Przy okazji dodawania wyszukiwarki fajnie byłoby przerobić też sam układ zaznaczania: źródło
    dodane do granych powinno **przeskakiwać do osobnej części UI** (lista/sekcja „wybrane"),
    zamiast zostawać w siatce wyników oznaczone tylko podświetleniem. Dziś przy filtrowaniu
    zaznaczony album potrafi zniknąć z widoku razem z wynikami wyszukiwania i nie widać, co
    właściwie jest w puli — osobna sekcja rozwiązuje jedno i drugie (podgląd całego wyboru
    niezależnie od aktualnego filtra + możliwość usunięcia pozycji bez odszukiwania jej w siatce).
- **Zakładka importu/eksportu** — jedno miejsce, które centralizuje wszystko, co da się
  importować i eksportować (kategorie, zestawy, CSV nakładki, pola nakładki, wyniki gier), zamiast
  przycisków rozsianych po poszczególnych ekranach.
  - Opcja **eksportu i importu całej konfiguracji Harmonify jednym plikiem** (np. ZIP z plikami
    JSON/CSV w środku) — przeniesienie całego stanu na inny komputer albo kopia zapasowa jednym
    kliknięciem. Zgodne z zasadą, że pliki są źródłem prawdy, a IndexedDB tylko kopią roboczą.
  - Do rozstrzygnięcia: czy paczka obejmuje połączenie z Navidrome (adres, użytkownik) i jak
    unikamy wrzucania do niej poświadczeń.

## Możliwość wyeksportowania navidromeOverlay utworów tylko z danego albumu/playlisty
