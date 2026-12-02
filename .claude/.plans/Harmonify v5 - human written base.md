# Harmonify v5

Dokument wymagań biznesowych wersji 5

## Integracja z Navidrome

Fundamentalna zmiana która wymaga dogłębnego zaprojektowania. Wprowadzenie tej zmiany jest równoznaczne z porzuceniem projektu https://github.com/MarcinSkic/harmonify-music-server .

### Założenia

- Mogę dowolnie wybierać album lub playlistę do odtworzenia w trybie randomowym
- W trybie z kategoriami do zastanowienia
  1. Albo każdy utwór jest wzbogacany na podstawie swojego PID i przy wybraniu playlisty/albumu oraz zestawu kategori harmonify zgłasza ile utworów nadaje się do gry w tym trybie
  2. Albo tak jak dotychczas do playlist/albumów przypisane jest granie w kategorię
- Na razie integracja w trybie singleplayer, ale w przyszłości dojdzie multiplayer
- Użytkownik wybiera serwer przy wchodzeniu na stronę i jego wybór jest zapisywany lokalnie

## Lepszy system losowania utworów

System jest zależny od migracji na navidrome bo fundamentalne założenia zmienią się żeby pasować do tego serwera

- Znacznie przebudować system kategori
  - Utwory nie są przypisywane na podstawie tagów, tylko wartości w danych polach metadanych, np. kategoria Popularne Anime OP będzie zawierać utwory o wartościach `[grouping: op, popularity: 3]`
- Dodać system deduplikacji na podstawie wartości pól. Nie może się powtórzyć więcej niż N razy utwór o tej samej wartości w polu X i polu Y. Potrzebny feature żeby prowadzić ten konkurs wielokrotnie w tym samym mieście
  - Należy stworzyć mechanizm który pozwoli zdefiniować ile maksymalnie razy może wystąpić dana wartość w polu Y, np. dla tej samej wartości pola `work`, te same wartości w polu `grouping` mogą pojawić się maksymalnie raz. Dodatkowo tag definiujący też na samego siebie może ograniczyć że np. nie więcej niż 3 razy. Ten mechanizm powinien być uruchamiany w trakcie sortowania utworów do odpowiednich kategorii, przed rozpoczęciem gry.
  - Dodatkowo fajnie jakby dało się pisać wyjątki, ale to poza scopem wstępnej implementacji (też do przemyślenia czy lepiej wyjątki jako pole wewnątrz głównej definicji dla danego pola, czy jako oddzielna bardziej płaska struktura)
  - Przykładowa struktura danych która by przekazywała te wszystkie informacje:

```json
{
  "valuesLimitations": [
    {
      "name": "work",
      "selfLimit": 3,
      "otherValuesLimit": [
        {
          "name": "grouping",
          "limit": 1,
          "exceptions": [
            {
              "value": "op",
              "limit": 2
            }
          ]
        }
      ],
      "exceptions": [
        {
          "value": "Urusei Yatsura",
          "selfLimit": 2
        },
        {
          "value": "Puella Magi Madoka Magica",
          "selfLimit": 4,
          "otherValuesLimit": [
            {
              "name": "grouping",
              "limit": 2,
              "exceptions": [
                {
                  "value": "ost",
                  "limit": 1
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

- Dodać system minimalnej odległości, nie może wylosować utworu o tej samej wartości w danym polu jak minęło mniej niż X rund przed ostatnim.
  - Prawdopodobnie wymagałoby zmian w systemie losowania, powinno się ono dziać dynamicznie w trakcie gry żeby móc podejmować decyzję że nie bierze utworu bo już była seria przed chwilą, a nie tworzyć listę już przy rozpoczęciu (nie wiadomo które kategorie gracze będą wybierać więc nie da się stworzyć listy utworów z wyprzedzeniem tak jak jest teraz)
  - Jeśli w danej kategorii nie ma już więcej utworów spełniających tą regułę to niech weźmie ten najdalszy
