import type { PickerLayout, PickerTile } from '../pickerLayout'
import { describe, expect, it } from 'vitest'
import {
  COLUMNS_TILE_GAP,
  countDescriptionLines,
  fitPickerColumns,
  fitPickerList,
  LIST_TILE_GAP,
} from '../pickerLayout'

function tile(name: string, badge = '×1', description = ''): PickerTile {
  return {
    name,
    badge,
    description,
    isRandom: false,
  }
}

function random(badge: string): PickerTile {
  return {
    name: 'Random',
    badge,
    description: '',
    isRandom: true,
  }
}

const POPULARITY = [
  random('×1'),
  tile('Popularny Motyw', '×0.7', 'Rozpozna go prawie każdy'),
  tile('Normalny Motyw', '×1.3', 'Dla tych, którzy naprawdę oglądali'),
]
const FILM = tile('Film', '×1.1', 'Muzyka z filmów kinowych')
const SERIES = tile('Serial', '×0.9', 'Czołówki i motywy z seriali')
const ANIMATED = tile('Animowany', '×0.9', 'Kreskówki, anime i animacje 3D')
const LIVE_ACTION = tile('Z aktorami', '×1', 'Filmy i seriale aktorskie')

const MOVIE_DECADES = [
  random('×1.2'),
  tile('Przed 1980', '×1', 'Klasyka kina i telewizji'),
  ...[
    '1980s',
    '1990s',
    '2000s',
    '2010s',
    '2020s',
  ].map(name => tile(name)),
]
const MOVIES = [
  POPULARITY,
  MOVIE_DECADES,
  [
    random('×1.2'),
    FILM,
    SERIES,
    ANIMATED,
    LIVE_ACTION,
  ],
]
const MOVIES_4 = [
  POPULARITY,
  [
    random('×1.2'),
    tile('Przed 1990', '×1', 'Klasyka kina i telewizji'),
    ...['1990s', '2000s', '2010s', '2020s'].map(name => tile(name)),
  ],
  [
    random('×1.2'),
    FILM,
    SERIES,
  ],
  [
    random('×1.2'),
    ANIMATED,
    LIVE_ACTION,
  ],
]

const GAME_POPULARITY: [name: string, multiplier: number, description?: string][] = [
  ['Popularne Motywy Gier', 0.6, 'Muzykę którą słyszałeś mimo nie grania'],
  ['Bardzo Popularne Gry', 0.4],
  ['Popularne Gry', 0.8],
  ['Rzadkie Gry', 1.2],
  ['Niszowe Gry', 1.6],
  ['Bardzo Niszowe Gry', 2],
]
const GAME_KINDS = [
  'Pre 2000',
  'Dekada 2000 - 2009',
  'Dekada 2010 - 2019',
  'Dekada 2020 - 2029',
  'Gry Strategiczne',
  'Gry Logiczne',
  'Gry Akcji 2D',
  'Gry Akcji 3D',
  'Gry Strzelanki',
  'Gry RPG',
  'Gry Symulacyjne',
  'Gry Survival',
]
const GAMES = [
  GAME_POPULARITY.map(([name, multiplier, description]) => tile(name, `×${multiplier}`, description)),
  GAME_KINDS.map(name => tile(name)),
]

// A single group shows points (base 10) instead of multipliers.
const GAMES_KACZKA = [
  [
    ...GAME_POPULARITY.map(([name, multiplier, description]) => tile(name, `${multiplier * 10}`, description)),
    ...GAME_KINDS.map(name => tile(name, '10')),
    ...[
      'MartinDraft',
      'flipt0',
      'potrec',
      'spiky',
      'sorennx',
      'jilquero',
    ]
      .map(name => tile(name, '10', 'grał w to')),
    tile('Nikt', '12', 'grał w to'),
  ],
]
const ANIME = [
  [
    ...['Popularne', 'Rzadkie', 'Niszowe'].flatMap(popularity =>
      ['OP', 'ED', 'OST', 'IN'].map(kind => tile(`${popularity} Anime ${kind}`, '12')),
    ),
    ...GAME_KINDS.slice(0, 4).map(name => tile(name, '10')),
  ],
]

const DESKTOP_WIDTH = 1392
const GROUP_GAP = 51
const PHONE_WIDTH = 366
const PHONE_HEIGHT = 568
const LONG_WORD = 'x'.repeat(500)

function getDesktopHeight(groups: PickerTile[][]): number {
  return groups.length === 1
    ? 780
    : 600
}

function fitDesktop(groups: PickerTile[][]): PickerLayout {
  return fitPickerColumns(groups, DESKTOP_WIDTH, getDesktopHeight(groups), GROUP_GAP)
}

/** Height of the tallest group; whatever exceeds the available height has to scroll. */
function getContentHeight(groups: PickerTile[][], layout: PickerLayout, gap: number): number {
  const rows = Math.max(0, ...groups.map((group, i) => Math.ceil(group.length / layout.columns[i])))
  const height = rows * layout.rowHeight + Math.max(0, rows - 1) * gap
  // Rows are fractional: filling the area exactly may exceed it by a rounding error.
  return Number(height.toFixed(2))
}

function expectSaneSizes(layout: PickerLayout) {
  const { columns, columnWidth, ...sizes } = layout
  for (const size of Object.values(sizes)) {
    expect(Number.isFinite(size)).toBe(true)
    expect(size).toBeGreaterThan(0)
  }
  expect(Number.isFinite(columnWidth)).toBe(true)
  expect(columnWidth).toBeGreaterThanOrEqual(0)
  for (const count of columns)
    expect(count).toBeGreaterThanOrEqual(1)
}

describe('fitPickerColumns', () => {
  const sets: [name: string, groups: PickerTile[][]][] = [
    ['Movies', MOVIES],
    ['Movies with 4 dimensions', MOVIES_4],
    ['Games', GAMES],
    ['Games Kaczka', GAMES_KACZKA],
    ['Anime', ANIME],
  ]

  it.each(sets)('fits %s without scrolling', (_, groups) => {
    const layout = fitDesktop(groups)

    expectSaneSizes(layout)
    expect(getContentHeight(groups, layout, COLUMNS_TILE_GAP)).toBeLessThanOrEqual(getDesktopHeight(groups))
    expect(layout.nameFontSize).toBeGreaterThanOrEqual(18)
    expect(layout.nameFontSize).toBeLessThanOrEqual(38)
    expect(layout.rowHeight).toBeGreaterThanOrEqual(44)
    expect(layout.rowHeight).toBeLessThanOrEqual(180)

    expect(layout.columns).toHaveLength(groups.length)
    const total = layout.columns.reduce((sum, count) => sum + count, 0)
    const gaps = (groups.length - 1) * GROUP_GAP + (total - groups.length) * COLUMNS_TILE_GAP
    expect(total * layout.columnWidth + gaps).toBeCloseTo(DESKTOP_WIDTH)
  })

  it('never shrinks the type when there are fewer categories', () => {
    const fonts = [25, 16, 8, 4, 1].map(count =>
      fitDesktop([
        GAMES_KACZKA[0].slice(0, count),
      ]).nameFontSize,
    )
    expect(fonts).toEqual([...fonts].sort((a, b) => a - b))
    expect(fonts.at(-1)).toBeGreaterThan(fonts[0])
  })

  it('falls back to one scrolling column per group when nothing fits', () => {
    const layout = fitPickerColumns(GAMES, 768, 200, GROUP_GAP)
    expect(layout).toMatchObject({
      columns: [1, 1],
      rowHeight: 72,
      nameFontSize: 14,
    })
    expect(getContentHeight(GAMES, layout, COLUMNS_TILE_GAP)).toBeGreaterThan(200)
  })

  it('falls back as well when a single word fits no tile', () => {
    const layout = fitDesktop([
      [
        tile(LONG_WORD),
        tile('Film'),
      ],
    ])
    expect(layout).toMatchObject({
      columns: [1],
      rowHeight: 72,
      nameFontSize: 14,
    })
  })

  it.each([
    [0, 0],
    [0, 600],
    [DESKTOP_WIDTH, 0],
  ])('stays finite for a %i x %i area', (width, height) => {
    for (const [, groups] of sets)
      expectSaneSizes(fitPickerColumns(groups, width, height, GROUP_GAP))
  })

  it('stays finite with no groups and with empty ones', () => {
    for (const groups of [
      [],
      [[]],
      [[], []],
    ]) {
      const layout = fitDesktop(groups)
      expectSaneSizes(layout)
      expect(layout.columns).toHaveLength(groups.length)
    }
    const mixed = [POPULARITY, []]
    const layout = fitDesktop(mixed)
    expectSaneSizes(layout)
    expect(getContentHeight(mixed, layout, COLUMNS_TILE_GAP)).toBeLessThanOrEqual(getDesktopHeight(mixed))
  })
})

describe('fitPickerList', () => {
  it.each([
    ['Movies decades', MOVIE_DECADES, false],
    ['Games kinds', GAMES[1], true],
  ])('keeps comfortable tiles for %s', (_, tiles, scrolls) => {
    const layout = fitPickerList(tiles, PHONE_WIDTH, PHONE_HEIGHT)
    expectSaneSizes(layout)
    expect(layout.columns).toEqual([1])
    expect(layout.rowHeight).toBeGreaterThanOrEqual(72)
    expect(layout.rowHeight).toBeLessThanOrEqual(92)
    expect(layout.nameFontSize).toBeGreaterThanOrEqual(18)
    expect(layout.nameFontSize).toBeLessThanOrEqual(26)
    expect(getContentHeight([tiles], layout, LIST_TILE_GAP) > PHONE_HEIGHT).toBe(scrolls)
  })

  it('does not scroll when the rows fill the height exactly', () => {
    const minHeight = 7 * 72 + 6 * LIST_TILE_GAP
    const getHeightIn = (height: number) => getContentHeight(
      [MOVIE_DECADES],
      fitPickerList(MOVIE_DECADES, PHONE_WIDTH, height),
      LIST_TILE_GAP,
    )
    for (let height = minHeight; height <= 690; height++)
      expect(getHeightIn(height)).toBe(height)
    expect(getHeightIn(minHeight - 1)).toBe(minHeight)
  })

  it('prefers smaller type to wrapping, and wraps rather than go below the minimum', () => {
    const short = fitPickerList([
      tile('Film'),
    ], PHONE_WIDTH, PHONE_HEIGHT)
    const shrunk = fitPickerList([
      tile('Dekada 2000 - 2009'),
    ], PHONE_WIDTH, PHONE_HEIGHT)
    // Too long for one line even at 18px, so it wraps and the type can grow again.
    const wrapped = fitPickerList([
      tile('Dekada 2000 - 2009 i później'),
    ], PHONE_WIDTH, PHONE_HEIGHT)
    expect(short.nameFontSize).toBe(26)
    expect(shrunk.nameFontSize).toBeLessThan(26)
    expect(wrapped.nameFontSize).toBeGreaterThan(shrunk.nameFontSize)
  })

  it.each([
    [0, 0],
    [0, PHONE_HEIGHT],
    [PHONE_WIDTH, 0],
  ])('stays finite for a %i x %i area', (width, height) => {
    expectSaneSizes(fitPickerList(MOVIE_DECADES, width, height))
  })

  it('keeps every Anime name on one line on a 390px phone', () => {
    const { nameFontSize } = fitPickerList(ANIME[0], 358, 630)
    expect(nameFontSize).toBeGreaterThanOrEqual(18)
    // Names only ever wrap at 20px and more, so smaller type means that all of them take one line.
    expect(nameFontSize).toBeLessThan(20)
  })

  it('grows the rows when a name and its description do not fit the usual one', () => {
    const wordy = tile('Bardzo niszowe gry strategiczne', '×1.6', 'Dla tych, którzy naprawdę grali')
    const layout = fitPickerList([
      tile('Film'),
      wordy,
    ], 328, PHONE_HEIGHT)
    expect(layout.nameFontSize).toBe(20)
    expect(countDescriptionLines(wordy, layout)).toBe(1)
    // "Bardzo niszowe / gry / strategiczne" and a line of description, plus padding and border.
    const textHeight = 3 * layout.nameFontSize * 1.15 + layout.descriptionFontSize * 1.3
    expect(layout.rowHeight).toBeGreaterThanOrEqual(textHeight + 12)
  })

  it('handles an empty list and a word longer than the line', () => {
    const empty = fitPickerList([], PHONE_WIDTH, PHONE_HEIGHT)
    expectSaneSizes(empty)

    const long = fitPickerList([
      tile(LONG_WORD, '×1', LONG_WORD),
    ], PHONE_WIDTH, PHONE_HEIGHT)
    expectSaneSizes(long)
    expect(long.nameFontSize).toBe(20)
  })
})

describe('countDescriptionLines', () => {
  it('counts no lines without a description and at least one with it', () => {
    const layout = fitDesktop(MOVIES)
    for (const movieTile of MOVIES.flat()) {
      const lines = countDescriptionLines(movieTile, layout)
      if (movieTile.description)
        expect(lines).toBeGreaterThanOrEqual(1)
      else
        expect(lines).toBe(0)
    }
  })

  it('gives a description the two lines it needs', () => {
    const twoLines = tile('Film', '×1', 'Muzyka z filmów kinowych i telewizyjnych, także tych mniej znanych')
    const layout = fitPickerList([twoLines], 358, PHONE_HEIGHT)
    expect(countDescriptionLines(twoLines, layout)).toBe(2)
  })

  it('stays finite and positive for an overlong word or an unmeasured area', () => {
    const long = tile(LONG_WORD, '×1', LONG_WORD)
    for (const layout of [
      fitDesktop([
        [long],
      ]),
      fitPickerColumns([
        [long],
      ], 0, 0, GROUP_GAP),
    ]) {
      const lines = countDescriptionLines(long, layout)
      expect(Number.isInteger(lines)).toBe(true)
      expect(lines).toBeGreaterThanOrEqual(1)
    }
  })
})
