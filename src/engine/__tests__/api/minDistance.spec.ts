import type { FieldBag, FieldMinDistance } from '../../index'
import { describe, expect, it } from 'vitest'
import { isCategoryPoolExhausted, playCombination, startCategoryGame } from '../../index'
import { genreIs, makeCategory, oneDimension, stateWithPools } from '../fixtures'
import { seededRandom } from '../seededRandom'

const dimensions = oneDimension([
  makeCategory('all', genreIs('any')),
])

function work(...values: string[]): FieldBag {
  return { work: values }
}

/** The history of rounds that each played one work, oldest first. */
function playedWorks(...works: string[]): FieldBag[] {
  return works.map(value => work(value))
}

/** The track dealt out of the candidates, given in pool order, after the rounds of the history. */
function dealt(
  candidates: Record<string, FieldBag>,
  history: FieldBag[],
  minDistances: FieldMinDistance[],
): string | undefined {
  const played = Object.fromEntries(history.map((fields, index) => [`round${index + 1}`, fields]))
  const tracksById = Object.fromEntries(
    Object.entries({
      ...played,
      ...candidates,
    }).map(([id, fields]) => [
      id,
      { fields },
    ]),
  )
  return playCombination(
    {
      dimensions,
      categoryPoolState: stateWithPools({
        all: Object.keys(candidates),
      }, Object.keys(played)),
      minDistances,
      categoryLimit: 'none',
      rounds: [],
    },
    { dim: 'all' },
    tracksById,
    () => {
      throw new Error('The choice draws nothing: the pool is already in random order')
    },
  )?.trackId
}

describe('minimum distances between tracks sharing a value', () => {
  it('deal the first track of the pool without any rule', () => {
    expect(dealt({
      m: work('Madoka'),
      f: work('Fate'),
    }, playedWorks('Madoka'), [])).toBe('m')
  })

  it('deal nothing from an empty pool', () => {
    expect(dealt({}, playedWorks('Madoka'), [
      { name: 'work', distance: 5 },
    ])).toBeUndefined()
  })

  it('constrain nothing before the first round', () => {
    expect(dealt({
      m: work('Madoka'),
      f: work('Fate'),
    }, [], [
      { name: 'work', distance: 5 },
    ])).toBe('m')
  })

  it('under 5 let a work of round 3 back in round 8, not in round 7', () => {
    const candidates = {
      m: work('Madoka'),
      f: work('Fate'),
    }
    const rules = [
      { name: 'work', distance: 5 },
    ]

    expect(dealt(candidates, playedWorks('A', 'B', 'Madoka', 'C', 'D', 'E', 'F'), rules)).toBe('m')
    expect(dealt(candidates, playedWorks('A', 'B', 'Madoka', 'C', 'D', 'E'), rules)).toBe('f')
  })

  it('under 2 only keep a work from playing back to back, and under 1 nothing', () => {
    const candidates = {
      m: work('Madoka'),
      f: work('Fate'),
    }

    expect(dealt(candidates, playedWorks('Madoka'), [
      { name: 'work', distance: 2 },
    ])).toBe('f')
    expect(dealt(candidates, playedWorks('Madoka', 'A'), [
      { name: 'work', distance: 2 },
    ])).toBe('m')
    expect(dealt(candidates, playedWorks('Madoka'), [
      { name: 'work', distance: 1 },
    ])).toBe('m')
  })

  it('count from the last round with the value, not the first', () => {
    expect(dealt({
      m: work('Madoka'),
      f: work('Fate'),
    }, playedWorks('Madoka', 'A', 'Madoka', 'B'), [
      { name: 'work', distance: 3 },
    ])).toBe('f')
  })

  it('count the rounds without the value too', () => {
    expect(dealt({
      m: work('Madoka'),
      f: work('Fate'),
    }, [
      work('Madoka'),
      {},
      {},
      {},
    ], [
      { name: 'work', distance: 4 },
    ])).toBe('m')
  })

  it('deal the first track they allow, not the one furthest from its last round', () => {
    // Madoka is exactly far enough, Fate never played.
    expect(dealt({
      m: work('Madoka'),
      f: work('Fate'),
    }, playedWorks('Madoka', 'Nanoha'), [
      { name: 'work', distance: 2 },
    ])).toBe('m')
  })

  it('never hold back a track without a value in the field', () => {
    const rules = [
      { name: 'work', distance: 5 },
    ]

    expect(dealt({
      m: work('Madoka'),
      none: {},
    }, playedWorks('Madoka'), rules)).toBe('none')
    expect(dealt({
      m: work('Madoka'),
      blank: work('  '),
    }, [
      work('  ', 'Madoka'),
    ], rules)).toBe('blank')
  })

  it('compare values regardless of case, but take the field name exactly', () => {
    const candidates = {
      m: work('madoka'),
      f: work('Fate'),
    }
    const rules = [
      { name: 'work', distance: 3 },
    ]

    expect(dealt(candidates, playedWorks('MADOKA'), rules)).toBe('f')
    expect(dealt(candidates, [
      {
        Work: ['madoka'],
      },
    ], rules)).toBe('m')
  })

  it('hold a track back for any of its values', () => {
    // Madoka is four rounds back and fine; Nanoha ran last round.
    expect(dealt({
      crossover: work('Madoka', 'Nanoha'),
      f: work('Fate'),
    }, playedWorks('Madoka', 'A', 'B', 'Nanoha'), [
      { name: 'work', distance: 3 },
    ])).toBe('f')
  })

  it('must all be kept when there are several', () => {
    const history = [
      {
        work: ['Madoka'],
        grouping: ['op'],
      },
      {
        work: ['Nanoha'],
        grouping: ['ed'],
      },
    ]
    const candidates = {
      farWorkCloseGrouping: {
        work: ['Madoka'],
        grouping: ['ed'],
      },
      closeWorkFarGrouping: {
        work: ['Nanoha'],
        grouping: ['op'],
      },
      both: {
        work: ['Madoka'],
        grouping: ['op'],
      },
    }

    expect(dealt(candidates, history, [
      { name: 'work', distance: 2 },
      { name: 'grouping', distance: 2 },
    ])).toBe('both')
  })

  it('follow the tighter of two rules for one field', () => {
    expect(dealt({
      m: work('Madoka'),
      f: work('Fate'),
    }, playedWorks('Madoka', 'A'), [
      { name: 'work', distance: 2 },
      { name: 'work', distance: 3 },
    ])).toBe('f')
  })

  describe('when no track can keep them', () => {
    it('deal the one that breaks them by the least', () => {
      expect(dealt({
        n: work('Nanoha'),
        m: work('Madoka'),
      }, playedWorks('Madoka', 'Nanoha'), [
        { name: 'work', distance: 3 },
      ])).toBe('m')
    })

    it('measure the breach against the distance of the rule, not by the bare gap', () => {
      // OST is 6 rounds back of the 10 required, Madoka 4 of 5: the smaller gap is the smaller breach.
      const history = [
        {},
        {},
        {},
        {},
        {
          album: ['OST'],
        },
        {},
        work('Madoka'),
        {},
        {},
        {},
      ]

      expect(dealt({
        ost: {
          album: ['OST'],
        },
        m: work('Madoka'),
      }, history, [
        { name: 'work', distance: 5 },
        { name: 'album', distance: 10 },
      ])).toBe('m')
    })

    it('deal the first of those that break them equally', () => {
      expect(dealt({
        m1: work('Madoka'),
        m2: work('Madoka'),
      }, playedWorks('Madoka', 'Nanoha'), [
        { name: 'work', distance: 4 },
      ])).toBe('m1')
    })
  })

  it.each([1, 2, 3, 4, 5])('are broken in a whole game only when nothing else is left (seed %i)', (seed) => {
    // Five tracks of one work against five others: ten rounds cannot keep Madoka 5 apart.
    const works = [
      'Madoka',
      'Madoka',
      'Madoka',
      'Madoka',
      'Madoka',
      'Nanoha',
      'Fate',
      'Symphogear',
      'Kanon',
      'Clannad',
    ]
    const tracks = works.map((value, index) => ({
      id: `t${index}`,
      fields: {
        work: [value],
        genre: ['any'],
      },
    }))
    const workOf = (trackId: string) => works[Number(trackId.slice(1))]
    const distance = 5
    const random = seededRandom(seed)
    const start = startCategoryGame(tracks, dimensions, random)
    const tracksById = Object.fromEntries(tracks.map(track => [track.id, track]))

    let { categoryPoolState } = start
    let breaches = 0
    while (!isCategoryPoolExhausted(categoryPoolState, start.dimensions)) {
      const recentWorks = categoryPoolState.playedTrackIds.slice(1 - distance).map(workOf)
      const hadAllowedTrack = categoryPoolState.categoryPools.all.some(id => !recentWorks.includes(workOf(id)))
      const round = playCombination(
        {
          dimensions: start.dimensions,
          categoryPoolState,
          minDistances: [
            { name: 'work', distance },
          ],
          categoryLimit: 'none',
          rounds: [],
        },
        { dim: 'all' },
        tracksById,
        random,
      )!

      expect(recentWorks.includes(workOf(round.trackId))).toBe(!hadAllowedTrack)
      if (!hadAllowedTrack)
        breaches++
      ;({ categoryPoolState } = round)
    }

    expect([...categoryPoolState.playedTrackIds].sort()).toEqual(tracks.map(({ id }) => id))
    expect(breaches).toBeGreaterThanOrEqual(3)
  })
})
