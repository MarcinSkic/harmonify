# Harmonify v6 — krok 5.5: odpowiedzi graczy

> Krok 5.5 [planu refaktoru](./Harmonify%20v6%20—%20plan%20refaktoru%20i%20scalenia.md), decyzja S9b.
> Wiadomości: [kontrakt pokoju](./Harmonify%20v6%20—%20krok%205.1.md) (`answer`, `answers`,
> `answeredTeamIds`), bez zmian. Serwer bez zmian. Punktacja pokojowa to 5.6.

## Gracz

- W fazie `playing` gracz z drużyną ma na swojej stronie pole „Your answer” i przycisk „Send”.
  Widz bez drużyny pola nie ma, tylko dołączenie do drużyny, jak dotąd.
- Liczy się pierwsza odpowiedź drużyny. Gdy id drużyny jest w `answeredTeamIds`, wszyscy jej członkowie
  od razu mają zamiast pola „Your team has answered”. Ten, kto wysłał, widzi pod tym swój tekst.
- O przyjęciu odpowiedzi mówi dopiero migawka z serwera. Do tego czasu przycisk jest nieaktywny, a tekst
  zostaje w polu. Bez połączenia nie da się wysłać i tekst też zostaje; odmowa albo zerwanie
  połączenia odblokowuje przycisk.
- Przegrany wyścig z kolegą z drużyny (`alreadyAnswered`) nie pokazuje błędu, bo widać blokadę.
  Spóźnienie (`answerClosed`) daje krótki komunikat.
- Nowa runda albo gra zaczyna się z pustym polem. Zmiana innych rzeczy w pokoju w trakcie pisania
  (ktoś doszedł, inna drużyna odpowiedziała) nie rusza tekstu ani fokusu.
- 1–200 znaków po przycięciu. Bez podpowiedzi i autokorekty klawiatury, Enter wysyła, pole nie
  przejmuje fokusu samo (klawiatura zasłoniłaby ekran). Tekst pola co najmniej 16 px, bo mniejszy
  powiększa stronę na iPhonie.
- Gracze nie widzą odpowiedzi innych drużyn.

## Prowadzący

- W rundzie widzi listę drużyn, które odpowiedziały, w kolejności nadejścia.
- Treść odpowiedzi w fazie `playing` pokazujemy tylko przy włączonym `hostSeesAnswer`. Bez niego ekran
  prowadzącego może być widoczny dla wszystkich, więc są same nazwy drużyn, a treść dopiero po „Show answer”.
- Na ekranie punktów każda drużyna ma przy sobie swoją odpowiedź: miejsce w kolejności, tekst i nick.
  Drużyna bez odpowiedzi nie ma nic. Punkty przyznaje prowadzący jak dotąd.
- Długi tekst nie rozpycha układu, a w całości da się go przeczytać.

## Kod

- `stores/room.ts`: `answers` z wiadomości `answers`, czyszczone, gdy migawka przynosi inną rundę albo
  grę, oraz przy wyjściu z pokoju; akcja `answer(text)`.
- `useRoomGame()` oddaje odpowiedzi tylko wtedy, gdy ogłoszona runda to ta, którą prowadzący ma na
  ekranie. Bez połączenia w nowej rundzie nie mogą wisieć odpowiedzi z poprzedniej.
- Widok rundy i `ScoringForm` dostają odpowiedzi jako opcjonalne dane; w grze lokalnej ich nie ma
  i nic się nie zmienia.
- `clearAnswers` zostaje w kontrakcie nieużywane: utwór da się wymusić tylko przed fazą `playing`,
  a wtedy odpowiedzi jeszcze nie ma.

## Działa, gdy

- Testy: pole w każdej fazie i dla każdej roli; blokada u kolegi; przegrany wyścig; spóźnienie; brak
  połączenia; nowa runda; pisanie w trakcie migawek; lista i kolejność u prowadzącego z `hostSeesAnswer`
  i bez; odpowiedzi przy punktach; stare odpowiedzi nie przechodzą do nowej rundy; gra lokalna bez zmian.
- Z prawdziwym serwerem: dwie drużyny odpowiadają, w jednej dwóch graczy; prowadzący widzi po jednej
  odpowiedzi na drużynę, w kolejności, także po przeładowaniu; druga runda zaczyna się czysto.
- Dokumentacja i CHANGELOG opisują nowy stan.
