import type { CategoryMatch, Condition } from '@/db/schemas'
import { describe, expect, it } from 'vitest'
import { describeMatch } from '../describeMatch'

describe('describeMatch', () => {
  const cases: Array<[Condition, string]> = [
    [
      {
        is: { grouping: 'OP' },
      },
      'grouping is OP',
    ],
    [
      {
        isNot: { grouping: 'ED' },
      },
      'grouping is not ED',
    ],
    [
      {
        contains: { title: 'love' },
      },
      'title contains love',
    ],
    [
      {
        gt: { popularity: 3 },
      },
      'popularity > 3',
    ],
    [
      {
        lt: { workYear: 2000 },
      },
      'workYear < 2000',
    ],
    [
      {
        inTheRange: {
          workYear: [1990, 1999],
        },
      },
      'workYear 1990–1999',
    ],
    [
      {
        isMissing: { work: true },
      },
      'work is missing',
    ],
    [
      {
        isPresent: { work: true },
      },
      'work is present',
    ],
    // The negated operands an imported file may carry.
    [
      {
        isMissing: { work: false },
      },
      'work is present',
    ],
    [
      {
        isPresent: { work: false },
      },
      'work is missing',
    ],
  ]

  it.each(cases)('describes %o', (condition, text) => {
    expect(describeMatch({
      all: [condition],
    })).toBe(text)
  })

  it('joins the conditions with "and" or "or", as they are matched', () => {
    const conditions: Condition[] = [
      {
        is: { popularity: '3' },
      },
      {
        is: { grouping: 'OP' },
      },
    ]
    const texts = ([
      { all: conditions },
      { any: conditions },
    ] satisfies CategoryMatch[]).map(describeMatch)
    expect(texts).toEqual(['popularity is 3 and grouping is OP', 'popularity is 3 or grouping is OP'])
  })
})
