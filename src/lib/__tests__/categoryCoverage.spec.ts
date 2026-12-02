import type { CoverageCategory, CoverageDimension, CoverageTrack } from '../categoryCoverage'
import { describe, expect, it } from 'vitest'
import { buildCoverageReport } from '../categoryCoverage'

const openings: CoverageCategory = {
  id: 'cat-op',
  displayName: 'Popularne Anime OP',
  match: {
    all: [
      {
        is: { grouping: 'op' },
      },
      {
        gt: { popularity: 2 },
      },
    ],
  },
  multiplier: 1.5,
}

const anime: CoverageCategory = {
  id: 'cat-anime',
  displayName: 'Anime',
  match: {
    all: [
      {
        is: { genre: 'anime' },
      },
    ],
  },
  multiplier: 1,
}

const rock: CoverageCategory = {
  id: 'cat-rock',
  displayName: 'Rock',
  match: {
    all: [
      {
        is: { genre: 'rock' },
      },
    ],
  },
  multiplier: 2,
}

const tracks: CoverageTrack[] = [
  {
    id: 't1',
    fields: {
      grouping: ['op'],
      genre: ['Anime'],
      popularity: ['5'],
    },
  }, // both
  {
    id: 't2',
    fields: {
      grouping: ['op'],
      genre: ['Anime'],
      popularity: ['1'],
    },
  }, // anime only
  {
    id: 't3',
    fields: {
      genre: ['Rock'],
    },
  }, // none
]

function oneDimension(categories: CoverageCategory[]): CoverageDimension[] {
  return [
    { id: 'dim', name: 'Categories', categories },
  ]
}

describe('buildCoverageReport', () => {
  it('counts tracks per category', () => {
    const report = buildCoverageReport(tracks, oneDimension([openings, anime]), 10, null)

    expect(report.total).toBe(3)
    expect(report.basePoints).toBe(10)
    expect(report.dimensions).toEqual([
      { id: 'dim', name: 'Categories' },
    ])
    expect(report.perCategory).toEqual([
      {
        categoryId: 'cat-op',
        dimensionId: 'dim',
        displayName: 'Popularne Anime OP',
        multiplier: 1.5,
        count: 1,
        tooFewForRounds: false,
      },
      {
        categoryId: 'cat-anime',
        dimensionId: 'dim',
        displayName: 'Anime',
        multiplier: 1,
        count: 2,
        tooFewForRounds: false,
      },
    ])
  })

  it('counts tracks matched by no category and by more than one', () => {
    const report = buildCoverageReport(tracks, oneDimension([openings, anime]), 10, null)

    expect(report.matchedByNone).toBe(1)
    expect(report.matchedByMultiple).toBe(1)
  })

  it('counts every matched track as playable with a single dimension', () => {
    const report = buildCoverageReport(tracks, oneDimension([openings, anime]), 10, null)

    expect(report.playable).toBe(2)
  })

  it('counts every track as unmatched when there are no categories', () => {
    const report = buildCoverageReport(tracks, oneDimension([]), 10, null)

    expect(report).toEqual({
      total: 3,
      basePoints: 10,
      dimensions: [
        { id: 'dim', name: 'Categories' },
      ],
      perCategory: [],
      playable: 0,
      matchedByNone: 3,
      matchedByMultiple: 0,
    })
  })

  it('reports nothing playable without dimensions', () => {
    const report = buildCoverageReport(tracks, [], 10, null)

    expect(report.playable).toBe(0)
    expect(report.matchedByNone).toBe(3)
  })

  it('reports an empty pool', () => {
    const report = buildCoverageReport([], oneDimension([openings]), 10, 5)

    expect(report.total).toBe(0)
    expect(report.playable).toBe(0)
    expect(report.matchedByNone).toBe(0)
    expect(report.matchedByMultiple).toBe(0)
    expect(report.perCategory[0]).toEqual({
      categoryId: 'cat-op',
      dimensionId: 'dim',
      displayName: 'Popularne Anime OP',
      multiplier: 1.5,
      count: 0,
      tooFewForRounds: true,
    })
  })

  it('warns when a category holds fewer tracks than the planned rounds', () => {
    const report = buildCoverageReport(tracks, oneDimension([openings, anime]), 10, 2)

    expect(report.perCategory.map(c => c.tooFewForRounds)).toEqual([true, false])
  })

  it('never warns when rounds are unlimited', () => {
    const report = buildCoverageReport(tracks, oneDimension([openings, anime]), 10, null)

    expect(report.perCategory.every(c => !c.tooFewForRounds)).toBe(true)
  })

  describe('several dimensions', () => {
    const dimensions: CoverageDimension[] = [
      {
        id: 'kind',
        name: 'Kind',
        categories: [openings],
      },
      {
        id: 'genre',
        name: 'Genre',
        categories: [anime, rock],
      },
    ]

    it('tags each row with its dimension, in dimension order', () => {
      const report = buildCoverageReport(tracks, dimensions, 50, null)

      expect(report.dimensions).toEqual([
        { id: 'kind', name: 'Kind' },
        { id: 'genre', name: 'Genre' },
      ])
      expect(report.perCategory.map(row => [row.dimensionId, row.categoryId, row.count])).toEqual([
        ['kind', 'cat-op', 1],
        ['genre', 'cat-anime', 2],
        ['genre', 'cat-rock', 1],
      ])
    })

    it('counts as playable only tracks matching a category in every dimension', () => {
      // t1 is an opening and anime; t2 is anime but no opening; t3 is rock but no opening.
      const report = buildCoverageReport(tracks, dimensions, 50, null)

      expect(report.playable).toBe(1)
      expect(report.matchedByNone).toBe(0)
    })

    it('counts overlap within a dimension, not across dimensions', () => {
      // t1 matches one category in each dimension — by design, not an overlap.
      expect(buildCoverageReport(tracks, dimensions, 50, null).matchedByMultiple).toBe(0)

      const overlapping: CoverageDimension[] = [
        {
          id: 'kind',
          name: 'Kind',
          categories: [openings],
        },
        {
          id: 'genre',
          name: 'Genre',
          categories: [
            anime,
            { ...anime, id: 'cat-anime-2' },
          ],
        },
      ]
      expect(buildCoverageReport(tracks, overlapping, 50, null).matchedByMultiple).toBe(2)
    })

    it('has nothing playable when a dimension holds no categories', () => {
      const report = buildCoverageReport(tracks, [
        ...dimensions,
        { id: 'empty', name: 'Empty', categories: [] },
      ], 50, null)

      expect(report.playable).toBe(0)
    })
  })
})
