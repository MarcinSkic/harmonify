# Picker wheel — strojenie dźwięku „pstrykania"

Dźwięk generowany jest w `playWheelTick()` w
`src/pages/local/round/components/wheel.ts`. To krótki impuls szumu przepuszczony
przez filtr pasmowy i obwiednię głośności (efekt lekkiego „kliknięcia").

## Parametry

| Parametr | Obecna wartość | Co robi | Jak testować |
|---|---|---|---|
| `getNoiseBuffer` długość `ctx.sampleRate * 0.03` | 30 ms | Ile surowego szumu jest dostępne (górny limit długości kliknięcia). Nie słyszysz całości — obwiednia ucina wcześniej. | Rzadko trzeba ruszać; zostaw. |
| `filter.type = 'bandpass'` | pasmowy | Przepuszcza tylko wąskie pasmo częstotliwości wokół `frequency`, reszta wycięta → z „szszsz" robi się „pyk". | `highpass` = ostrzej/cieniej, `lowpass` = głucho/basowo. |
| `filter.frequency` | 2600 Hz | **Barwa/jasność kliknięcia.** Wyższe = jaśniejsze, cieńsze „cyk"; niższe = ciemniejsze, bardziej „tup". | Próbuj 1500 (miększe) ↔ 4000 (ostrzejsze). |
| `filter.Q` | 1.2 | Szerokość pasma. Wysokie Q = wąsko, bardziej tonalne/„dzwoniące"; niskie Q = szeroko, bardziej szumowe/naturalne. | Próbuj 0.7 (naturalniej) ↔ 5 (bardziej „ping"). |
| `gain...exponentialRampToValueAtTime(0.12, now + 0.0008)` | szczyt 0.12 po 0.8 ms | **Głośność** (0.12) i **atak** (0.8 ms). Krótki atak = ostrzejszy „klik". | Głośniej: 0.2–0.3. Cichszy: 0.05. |
| `gain...exponentialRampToValueAtTime(0.0001, now + 0.015)` | wygaszenie do 15 ms | **Długość kliknięcia** (decay). Krócej = suchszy „pstryk"; dłużej = bardziej „pyknięcie" z ogonem. | Próbuj 0.008 (bardzo suche) ↔ 0.04 (z ogonem). |
| `src.stop(now + 0.03)` | 30 ms | Twarde zakończenie źródła — musi być ≥ czas wygaszenia, inaczej dźwięk zostanie ucięty. | Zostaw ≥ decay. |

## Wskazówki

- Najszybciej usłyszysz różnicę zmieniając **`filter.frequency`** (barwa) i drugi
  `gain` **decay** (długość).
- Tempo/gęstość „pstrykania" nie jest w tym pliku — wynika z prędkości koła (tik na
  każdą granicę wycinka, max raz na klatkę animacji), więc zwalnia razem z kołem
  automatycznie. Sterują tym `SPIN_DURATION_MS` i `easeOutWheel` w `TeamWheel.vue`
  oraz liczba wycinków (drużyn).
