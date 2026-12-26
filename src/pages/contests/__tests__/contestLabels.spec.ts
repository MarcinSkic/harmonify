import type { Contest } from '@/db/schemas'
import { expect, it } from 'vitest'
import { contestRules, contestSummary } from '../contestLabels'

function makeContest(categoryCounts: number[], overrides: Partial<Contest> = {}): Contest {
  return {
    id: crypto.randomUUID(),
    name: 'Konkurs',
    dimensions: categoryCounts.map((count, index) => ({
      id: crypto.randomUUID(),
      name: `Dimension ${index}`,
      optional: false,
      skipMultiplier: 1,
      categories: Array.from({ length: count }, (_, n) => ({
        id: crypto.randomUUID(),
        displayName: `Category ${index}.${n}`,
        multiplier: 1,
        match: {
          all: [
            {
              is: { grouping: 'op' },
            },
          ],
        },
      })),
    })),
    basePoints: 10,
    valueLimitations: [],
    minDistances: [],
    createdAt: 0,
    ...overrides,
  }
}

it('counts the categories of all dimensions and names the dimensions only when there are several', () => {
  expect(contestSummary(makeContest([0]))).toBe('0 categories')
  expect(contestSummary(makeContest([1]))).toBe('1 category')
  expect(contestSummary(makeContest([1, 3]))).toBe('4 categories · 2 dimensions')
})

it('lists the rules a contest has', () => {
  expect(contestRules(makeContest([1]))).toBe('10 base points')
  expect(contestRules(makeContest([1], {
    basePoints: 1,
    valueLimitations: [
      { name: 'work', selfLimit: 1 },
    ],
    minDistances: [
      { name: 'work', distance: 5 },
      { name: 'album', distance: 2 },
    ],
  }))).toBe('1 base point · 1 limit · 2 distances')
})
