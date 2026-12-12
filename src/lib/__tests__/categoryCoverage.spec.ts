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
    {
      id: 'dim',
      name: 'Categories',
      optional: false,
      skipMultiplier: 1,
      categories,
    },
  ]
}

describe('buildCoverageReport', () => {
  it('counts tracks per category', () => {
    const report = buildCoverageReport(tracks, oneDimension([openings, anime]), 10, null)

    expect(report.total).toBe(3)
    expect(report.basePoints).toBe(10)
    expect(report.dimensions).toEqual([
      {
        id: 'dim',
        name: 'Categories',
        optional: false,
        skipMultiplier: 1,
        // Over the playable t1 (×1.5 and ×1) and t2 (×1).
        averageMultiplier: 3.5 / 3,
      },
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
        {
          id: 'dim',
          name: 'Categories',
          optional: false,
          skipMultiplier: 1,
          averageMultiplier: null,
        },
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
        optional: false,
        skipMultiplier: 1,
        categories: [openings],
      },
      {
        id: 'genre',
        name: 'Genre',
        optional: false,
        skipMultiplier: 1,
        categories: [anime, rock],
      },
    ]

    it('tags each row with its dimension, in dimension order', () => {
      const report = buildCoverageReport(tracks, dimensions, 50, null)

      expect(report.dimensions).toEqual([
        {
          id: 'kind',
          name: 'Kind',
          optional: false,
          skipMultiplier: 1,
          averageMultiplier: 1.5,
        },
        {
          id: 'genre',
          name: 'Genre',
          optional: false,
          skipMultiplier: 1,
          averageMultiplier: 1,
        },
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
          optional: false,
          skipMultiplier: 1,
          categories: [openings],
        },
        {
          id: 'genre',
          name: 'Genre',
          optional: false,
          skipMultiplier: 1,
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
        {
          id: 'empty',
          name: 'Empty',
          optional: false,
          skipMultiplier: 1,
          categories: [],
        },
      ], 50, null)

      expect(report.playable).toBe(0)
    })
  })

  describe('optional dimensions', () => {
    // Kind × Genre with the genre optional at ×1.2. Only t1 (an opening, anime) is playable; t3 is
    // rock but no opening, so it counts in Rock's `count` and nowhere in the average.
    const dimensions: CoverageDimension[] = [
      {
        id: 'kind',
        name: 'Kind',
        optional: false,
        skipMultiplier: 1,
        categories: [openings],
      },
      {
        id: 'genre',
        name: 'Genre',
        optional: true,
        skipMultiplier: 1.2,
        categories: [anime, rock],
      },
    ]

    it('carries optional and skipMultiplier and averages the multipliers over playable tracks only', () => {
      const report = buildCoverageReport(tracks, dimensions, 50, null)

      expect(report.dimensions[1]).toEqual({
        id: 'genre',
        name: 'Genre',
        optional: true,
        skipMultiplier: 1.2,
        // Rock (×2) holds t3, but t3 is not playable — averaging it in would give 1.5.
        averageMultiplier: 1,
      })
      expect(report.perCategory.find(row => row.categoryId === 'cat-rock')!.count).toBe(1)
    })

    it('leaves playable as it is when a dimension becomes optional', () => {
      const mandatory = dimensions.map(dimension => ({ ...dimension, optional: false }))

      expect(buildCoverageReport(tracks, dimensions, 50, null).playable)
        .toBe(buildCoverageReport(tracks, mandatory, 50, null).playable)
    })

    it('counts a track matching several categories of the dimension in each of them', () => {
      // Playable rock/anime track: in Genre it brings ×1 and ×2, so the average is 1.5.
      const both: CoverageTrack = {
        id: 'both',
        fields: {
          grouping: ['op'],
          genre: ['Anime', 'Rock'],
          popularity: ['5'],
        },
      }
      const report = buildCoverageReport([both], dimensions, 50, null)

      expect(report.dimensions[1].averageMultiplier).toBe(1.5)
    })

    it('has no average for a dimension without playable tracks', () => {
      const report = buildCoverageReport([tracks[2]], dimensions, 50, null)

      expect(report.playable).toBe(0)
      expect(report.dimensions.map(dimension => dimension.averageMultiplier)).toEqual([null, null])
    })
  })
})
