import type { CategoryPoolTrack } from '../categoryPool'
import type { CategoryDimension } from '../schemas'
import { describe, expect, it } from 'vitest'
import { startCategoryGame } from '../categoryGame'
import { skipToken } from '../categoryPool'
import { seededRandom } from './seededRandom'

function track(id: string, decade: string, genres: string[]): CategoryPoolTrack {
  return {
    id,
    fields: {
      decade: [decade],
      genre: genres,
    },
  }
}

/** A category per value of the field the dimension is named after. */
function dimension(field: string, values: string[], optional = false): CategoryDimension {
  return {
    id: field,
    name: field,
    optional,
    skipMultiplier: 1.5,
    categories: values.map(value => ({
      id: value,
      displayName: value,
      multiplier: 1,
      match: {
        all: [
          {
            is: { [field]: value },
          },
        ],
      },
    })),
  }
}

describe('startCategoryGame', () => {
  // `b` and `d` sit in both genres, `x` in none.
  const tracks = [
    track('a', '80s', ['drama']),
    track('b', '80s', ['drama', 'comedy']),
    track('c', '80s', ['comedy']),
    track('d', '90s', ['drama', 'comedy']),
    track('e', '90s', ['drama']),
    track('x', '80s', []),
  ]
  function filmContest(): CategoryDimension[] {
    return [
      dimension('decade', ['80s', '90s']),
      dimension('genre', ['drama', 'comedy'], true),
    ]
  }

  it('builds fixed pools for a fixed seed', () => {
    const { categoryPoolState } = startCategoryGame(tracks, filmContest(), seededRandom(1))

    expect(categoryPoolState.categoryPools).toEqual({
      '80s': ['x', 'b', 'a', 'c'],
      '90s': ['d', 'e'],
      'drama': ['d', 'b', 'a', 'e'],
      'comedy': ['c', 'b', 'd'],
    })
    expect(categoryPoolState.playedTrackIds).toEqual([])
  })

  it('counts every category and the Random tile of an optional dimension only', () => {
    const { categoryPoolState } = startCategoryGame(tracks, filmContest(), seededRandom(1))

    // The Random tile deals 5 tracks, not 4 + 3: a track in two genres counts once. The mandatory
    // decade has no such tile, so no count for it either.
    expect(categoryPoolState.initialCounts).toEqual({
      '80s': 4,
      '90s': 2,
      'drama': 4,
      'comedy': 3,
      [skipToken('genre')]: 5,
    })
  })

  it('gives the game its own copy of the dimensions', () => {
    const contest = filmContest()
    const { dimensions } = startCategoryGame(tracks, contest, seededRandom(1))
    expect(dimensions).toEqual(filmContest())

    contest[0].name = 'Changed'
    contest[1].categories[0].multiplier = 9
    contest[1].categories[0].match = {
      all: [
        {
          is: { genre: 'other' },
        },
      ],
    }
    contest[1].categories.pop()
    contest.pop()

    expect(dimensions).toEqual(filmContest())
  })

  it.each<{ name: string, contest: CategoryDimension[] }>([
    {
      name: 'no track spans every dimension',
      contest: [
        dimension('decade', ['80s']),
        dimension('genre', ['western']),
      ],
    },
    {
      name: 'a dimension has no categories',
      contest: [
        dimension('decade', ['80s']),
        dimension('genre', []),
      ],
    },
    { name: 'there are no dimensions', contest: [] },
  ])('throws when $name', ({ contest }) => {
    expect(() => startCategoryGame(tracks, contest, seededRandom(1)))
      .toThrow('No track in the selected sources matches a category in every dimension')
  })

  it('throws when the pools hold tracks but none in common', () => {
    const disjoint = [
      track('a', '80s', ['comedy']),
      track('b', '90s', ['drama']),
    ]
    const contest = [
      dimension('decade', ['80s']),
      dimension('genre', ['drama']),
    ]

    expect(() => startCategoryGame(disjoint, contest, seededRandom(1)))
      .toThrow('No track in the selected sources matches a category in every dimension')
  })
})
