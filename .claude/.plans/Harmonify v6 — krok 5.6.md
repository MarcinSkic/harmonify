# Harmonify v6 — krok 5.6: punktacja w pokoju

> Krok 5.6 [planu refaktoru](./Harmonify%20v6%20—%20plan%20refaktoru%20i%20scalenia.md), decyzja S9c.

## Dwa sposoby odpowiadania

Prowadzący wybiera w ustawieniach gry w pokoju, domyślnie z telefonów:

| | Z telefonów | Na głos |
|---|---|---|
| Gracz | podgląd gry i pole odpowiedzi | sam podgląd gry |
| „Take over” | nie ma: wszyscy odpowiadają jednocześnie | koło jak w grze lokalnej |
| Punkty poza turą (tryb kategorii) | ustawiany procent punktów kombinacji, domyślnie 25% | połowa, jak w grze lokalnej |

- Punkty zawsze przyznaje prowadzący. Czy drużyny spoza tury dostają je zawsze, czy tylko gdy drużyna
  z tury nie zgadła, zależy od niego, więc nie ma na to ustawienia.
- W trybie losowym każda drużyna może dostać pełne punkty, w obu sposobach, jak dotąd.
- Gra lokalna się nie zmienia i nie pokazuje tych ustawień.

## Ustawienia

- W setupie pokoju, wśród ustawień prowadzącego: przełącznik „Players answer on their devices”, a pod nim,
  gdy jest włączony i tryb to kategorie, „Points out of turn” w procentach (1–100).
- Należą do gry, nie do konkursu: nie trafiają do JSON-a konkursu ani do jego nadpisań. Zamrażają się
  z grą jako opcjonalne pola ustawień: `answersOnDevices`, `outOfTurnPercent`. Bez nich: na głos i połowa.
  Procent zapisujemy tylko przy odpowiedziach z telefonów w trybie kategorii.

## Punkty

- `takeoverPoints(fullPoints, percent = 50)` w silniku zostaje jedynym miejscem, które to liczy
  (zaokrąglenie do całych). Od tego samego procentu zależy próg `takeover` w `classifyScore`.
- Skróty w formularzu punktów dla drużyn spoza tury: „25%” i „25%+Bonus” z procentem gry, a przy połowie
  z gry lokalnej i na głos dalej „Half” i „Half+Bonus”.
- Gra pokojowa dokończona lokalnie (bez pokoju) zachowuje procent, a koło wraca, bo nikt już nie pisze.

## Kontrakt i serwer

- `GameState` dostaje wymagane `acceptsAnswers: boolean`: prawda, gdy gra ma `answersOnDevices`.
  Dopisane w [kontrakcie](./Harmonify%20v6%20—%20krok%205.1.md).
- Bez niego serwer odrzuca `answer` z `answerClosed`, a strona gracza nie pokazuje pola.
- Serwer i front trzeba wydać razem.

## Działa, gdy

- Testy: oba sposoby na ekranie prowadzącego i gracza; procent w skrótach, w zapisanym wyniku rundy
  i w progu `takeover`; połowa bez ustawień; setup lokalny bez nowych pól; konkurs ich nie zapisuje;
  gra zapisana przed tym krokiem daje się wznowić; serwer odrzuca odpowiedź, gdy ich nie przyjmuje.
- Z prawdziwym serwerem: gra w kategorie z telefonów z punktami dla dwóch drużyn i rankingiem zgodnym
  u graczy; gra na głos z kołem i bez pola u graczy.
- Dokumentacja i CHANGELOG obu repozytoriów opisują nowy stan.
