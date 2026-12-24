import type { Category, CategorySet, FieldLimitation, FieldMinDistance } from '@/db/schemas'
import { describe, expect, it } from 'vitest'
import {
  parseCategoriesJSON,
  parseCategorySetsJSON,
  serializeCategoriesJSON,
  serializeCategorySetsJSON,
} from '../categoryJson'

function makeCategory(overrides: Partial<Category> = {}): Category {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    displayName: 'Category',
    match: {
      all: [
        {
          is: { grouping: 'op' },
        },
      ],
    },
    multiplier: 1,
    createdAt: 1,
    ...overrides,
  }
}

function makeSet(name: string): CategorySet {
  return {
    id: `set-${name}`,
    name,
    dimensions: [
      {
        id: '22222222-2222-4222-8222-222222222222',
        name: 'Categories',
        optional: false,
        skipMultiplier: 1,
      },
    ],
    basePoints: 10,
    valueLimitations: [],
    minDistances: [],
    createdAt: 1,
  }
}

describe('serializeCategoriesJSON', () => {
  it('sorts by displayName and drops the persistence-only fields', () => {
    const json = serializeCategoriesJSON([
      makeCategory({ displayName: 'B' }),
      makeCategory({ displayName: 'A', description: 'first', multiplier: 1.5 }),
    ])

    expect(JSON.parse(json)).toEqual([
      {
        displayName: 'A',
        description: 'first',
        multiplier: 1.5,
        match: {
          all: [
            {
              is: { grouping: 'op' },
            },
          ],
        },
      },
      {
        displayName: 'B',
        multiplier: 1,
        match: {
          all: [
            {
              is: { grouping: 'op' },
            },
          ],
        },
      },
    ])
  })
})

describe('parseCategoriesJSON round trip', () => {
  const matches: Category['match'][] = [
    {
      all: [
        {
          is: { grouping: 'op' },
        },
      ],
    },
    {
      all: [
        {
          isNot: { grouping: 'ed' },
        },
      ],
    },
    {
      all: [
        {
          contains: { title: 'love' },
        },
      ],
    },
    {
      all: [
        {
          gt: { popularity: 2 },
        },
      ],
    },
    {
      all: [
        {
          lt: { popularity: 5 },
        },
      ],
    },
    {
      all: [
        {
          inTheRange: {
            year: [1990, 1999],
          },
        },
      ],
    },
    {
      all: [
        {
          isMissing: { mood: true },
        },
      ],
    },
    {
      all: [
        {
          isPresent: { mood: true },
        },
      ],
    },
    {
      any: [
        {
          is: { grouping: 'op' },
        },
        {
          gt: { popularity: 2 },
        },
      ],
    },
  ]

  it.each(matches)('survives serialize → parse → serialize for %j', (match) => {
    const original = serializeCategoriesJSON([
      makeCategory({ match }),
    ])
    const { rows, errors } = parseCategoriesJSON(original)

    expect(errors).toEqual([])
    expect(rows).toHaveLength(1)
    expect(rows[0].match).toEqual(match)
    expect(serializeCategoriesJSON(rows.map(row => makeCategory(row)))).toBe(original)
  })

  it('keeps the acceptance-criterion predicate intact', () => {
    const { rows, errors } = parseCategoriesJSON(JSON.stringify([
      {
        displayName: 'Popularne Anime OP',
        multiplier: 1.5,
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
      },
    ]))

    expect(errors).toEqual([])
    expect(rows[0]).toEqual({
      displayName: 'Popularne Anime OP',
      multiplier: 1.5,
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
    })
  })
})

describe('parseCategoriesJSON errors', () => {
  it('reports a broken element by index and imports the rest', () => {
    const { rows, errors } = parseCategoriesJSON(JSON.stringify([
      {
        displayName: 'Good',
        match: {
          all: [
            {
              is: { grouping: 'op' },
            },
          ],
        },
      },
      { displayName: 'No match at all' },
      {
        displayName: 'Also good',
        match: {
          any: [
            {
              contains: { title: 'x' },
            },
          ],
        },
      },
    ]))

    expect(rows.map(r => r.displayName)).toEqual(['Good', 'Also good'])
    expect(errors).toHaveLength(1)
    expect(errors[0].index).toBe(1)
  })

  it('rejects a condition mixing two operators', () => {
    const { rows, errors } = parseCategoriesJSON(JSON.stringify([
      {
        displayName: 'Mixed',
        match: {
          all: [
            {
              is: { grouping: 'op' },
              gt: { popularity: 2 },
            },
          ],
        },
      },
    ]))

    expect(rows).toEqual([])
    expect(errors).toHaveLength(1)
  })

  it('rejects a condition naming two fields', () => {
    const { rows, errors } = parseCategoriesJSON(JSON.stringify([
      {
        displayName: 'Two fields',
        match: {
          all: [
            {
              is: { grouping: 'op', mood: 'happy' },
            },
          ],
        },
      },
    ]))

    expect(rows).toEqual([])
    expect(errors).toHaveLength(1)
  })

  it('rejects a numeric operand written as a string', () => {
    const { rows, errors } = parseCategoriesJSON(JSON.stringify([
      {
        displayName: 'Stringy',
        match: {
          all: [
            {
              gt: { popularity: '2' },
            },
          ],
        },
      },
    ]))

    expect(rows).toEqual([])
    expect(errors).toHaveLength(1)
  })

  it('reports a name repeated inside the file at its own index', () => {
    const { rows, errors } = parseCategoriesJSON(JSON.stringify([
      {
        displayName: 'Twin',
        match: {
          all: [
            {
              is: { grouping: 'op' },
            },
          ],
        },
      },
      {
        displayName: 'Other',
        match: {
          all: [
            {
              is: { grouping: 'ed' },
            },
          ],
        },
      },
      {
        displayName: 'Twin',
        match: {
          all: [
            {
              is: { grouping: 'ost' },
            },
          ],
        },
      },
    ]))

    expect(rows.map(r => r.displayName)).toEqual(['Twin', 'Other'])
    expect(errors).toEqual([
      { index: 2, message: 'Duplicate category "Twin" in the file' },
    ])
  })

  it('rejects the old `points` key and any unknown key instead of dropping them', () => {
    const match = {
      all: [
        {
          is: { grouping: 'op' },
        },
      ],
    }
    const { rows, errors } = parseCategoriesJSON(JSON.stringify([
      { displayName: 'Old', points: 20, match },
      { displayName: 'Typo', multipler: 2, match },
      { displayName: 'Good', multiplier: 2, match },
    ]))

    expect(rows.map(r => r.displayName)).toEqual(['Good'])
    expect(errors[0]).toEqual({ index: 0, message: '`points` was replaced by `multiplier`' })
    expect(errors[1].index).toBe(1)
  })

  it('throws on text that is not JSON', () => {
    expect(() => parseCategoriesJSON('displayName,tagFilter\nOST,ost')).toThrow(/JSON parse error/)
  })

  it('throws when the JSON is not an array', () => {
    expect(() => parseCategoriesJSON('{"displayName":"OST"}')).toThrow(/array/)
  })
})

describe('category sets', () => {
  it('writes dimensions in set order, membership in `order`, and reads both back as array position', () => {
    const difficulty = {
      id: '33333333-3333-4333-8333-333333333333',
      name: 'Difficulty',
      optional: false,
      skipMultiplier: 1,
    }
    const genre = {
      id: '44444444-4444-4444-8444-444444444444',
      name: 'Genre',
      optional: false,
      skipMultiplier: 1,
    }
    const easy = makeCategory({ id: 'a', displayName: 'Easy' })
    const hard = makeCategory({ id: 'b', displayName: 'Hard' })
    const action = makeCategory({ id: 'c', displayName: 'Action' })
    const series = makeCategory({ id: 'd', displayName: 'Series' })

    const json = serializeCategorySetsJSON([
      {
        set: {
          ...makeSet('Konkurs 2026'),
          basePoints: 50,
          dimensions: [difficulty, genre],
        },
        members: [
          { category: series, dimensionId: genre.id, order: 1 },
          { category: hard, dimensionId: difficulty.id, order: 1 },
          { category: action, dimensionId: genre.id, order: 0 },
          { category: easy, dimensionId: difficulty.id, order: 0 },
        ],
      },
    ])

    const expected = {
      name: 'Konkurs 2026',
      basePoints: 50,
      dimensions: [
        {
          name: 'Difficulty',
          categories: ['Easy', 'Hard'],
        },
        {
          name: 'Genre',
          categories: ['Action', 'Series'],
        },
      ],
      valueLimitations: [],
      minDistances: [],
    }
    expect(JSON.parse(json)).toEqual([expected])

    const { rows, errors } = parseCategorySetsJSON(json)
    expect(errors).toEqual([])
    // A dimension written without `optional` / `skipMultiplier` reads back as mandatory ×1.
    expect(rows).toEqual([
      {
        ...expected,
        dimensions: expected.dimensions.map(dimension => ({
          ...dimension,
          optional: false,
          skipMultiplier: 1,
        })),
      },
    ])
  })

  it('writes optional and skipMultiplier only where they differ from the defaults, and reads them back', () => {
    const decade = {
      id: '55555555-5555-4555-8555-555555555555',
      name: 'Decade',
      optional: false,
      skipMultiplier: 1,
    }
    const popularity = {
      id: '66666666-6666-4666-8666-666666666666',
      name: 'Popularity',
      optional: true,
      skipMultiplier: 1.3,
    }
    const blind = {
      id: '77777777-7777-4777-8777-777777777777',
      name: 'Blind',
      optional: true,
      skipMultiplier: 1,
    }
    // Left mandatory after its multiplier was set — the value is kept, not lost on export.
    const mandatory = {
      id: '88888888-8888-4888-8888-888888888888',
      name: 'Mandatory',
      optional: false,
      skipMultiplier: 0.5,
    }

    const json = serializeCategorySetsJSON([
      {
        set: {
          ...makeSet('Filmy'),
          dimensions: [decade, popularity, blind, mandatory],
        },
        members: [],
      },
    ])

    const written = (JSON.parse(json) as Array<{ dimensions: unknown[] }>)[0].dimensions
    expect(written).toEqual([
      { name: 'Decade', categories: [] },
      {
        name: 'Popularity',
        optional: true,
        skipMultiplier: 1.3,
        categories: [],
      },
      {
        name: 'Blind',
        optional: true,
        categories: [],
      },
      {
        name: 'Mandatory',
        skipMultiplier: 0.5,
        categories: [],
      },
    ])
    // Key order of the written file: name, optional, skipMultiplier, categories.
    expect(Object.keys(written[1] as object)).toEqual([
      'name',
      'optional',
      'skipMultiplier',
      'categories',
    ])

    const { rows, errors } = parseCategorySetsJSON(json)
    expect(errors).toEqual([])
    expect(rows[0].dimensions.map(({ name, optional, skipMultiplier }) => ({ name, optional, skipMultiplier }))).toEqual(
      [decade, popularity, blind, mandatory].map(({ name, optional, skipMultiplier }) => ({ name, optional, skipMultiplier })),
    )
  })

  it('rejects a non-positive skipMultiplier and a non-boolean optional as row errors', () => {
    const { rows, errors } = parseCategorySetsJSON(JSON.stringify([
      {
        name: 'Zero',
        dimensions: [
          {
            name: 'Popularity',
            optional: true,
            skipMultiplier: 0,
            categories: [],
          },
        ],
      },
      {
        name: 'String',
        dimensions: [
          {
            name: 'Popularity',
            optional: 'yes',
            categories: [],
          },
        ],
      },
      {
        name: 'Fine',
        dimensions: [
          {
            name: 'Popularity',
            optional: true,
            skipMultiplier: 0.7,
            categories: [],
          },
        ],
      },
    ]))

    expect(rows.map(r => r.name)).toEqual(['Fine'])
    expect(errors.map(e => e.index)).toEqual([0, 1])
    expect(errors[0].message).toMatch(/^dimensions\.0\.skipMultiplier: /)
    expect(errors[1].message).toMatch(/^dimensions\.0\.optional: /)
  })

  it('keeps an empty dimension and defaults missing base points to 10', () => {
    const json = serializeCategorySetsJSON([
      {
        set: makeSet('Empty'),
        members: [],
      },
    ])
    expect(JSON.parse(json)).toEqual([
      expect.objectContaining({
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
      }),
    ])

    const { rows, errors } = parseCategorySetsJSON(JSON.stringify([
      {
        name: 'No base',
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
      },
    ]))
    expect(errors).toEqual([])
    expect(rows[0].basePoints).toBe(10)
  })

  it('rejects a set without dimensions, a repeated dimension name and a category in two dimensions', () => {
    const { rows, errors } = parseCategorySetsJSON(JSON.stringify([
      { name: 'No dimensions', dimensions: [] },
      {
        name: 'Twin dimensions',
        dimensions: [
          {
            name: 'Genre',
            categories: ['A'],
          },
          {
            name: 'Genre',
            categories: ['B'],
          },
        ],
      },
      {
        name: 'Shared category',
        dimensions: [
          {
            name: 'Difficulty',
            categories: ['A'],
          },
          {
            name: 'Genre',
            categories: ['B', 'A'],
          },
        ],
      },
      {
        name: 'Repeat within one dimension is fine',
        dimensions: [
          {
            name: 'Genre',
            categories: ['A', 'A'],
          },
        ],
      },
    ]))

    expect(rows.map(r => r.name)).toEqual(['Repeat within one dimension is fine'])
    expect(errors).toEqual([
      { index: 0, message: 'dimensions: A set needs at least one dimension' },
      { index: 1, message: 'Duplicate dimension "Genre" in set "Twin dimensions"' },
      { index: 2, message: 'Category "A" is in both dimensions "Difficulty" and "Genre" of set "Shared category"' },
    ])
  })

  it('rejects a set in the old flat `categories` shape instead of importing it empty', () => {
    const { rows, errors } = parseCategorySetsJSON(JSON.stringify([
      {
        name: 'Old',
        categories: ['A'],
      },
      {
        name: 'Typo',
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
        basepoints: 50,
      },
    ]))

    expect(rows).toEqual([])
    expect(errors[0]).toEqual({ index: 0, message: '`categories` was replaced by `dimensions`' })
    expect(errors[1].index).toBe(1)
  })

  it('uses the same shape for one set and for many', () => {
    const one = JSON.parse(serializeCategorySetsJSON([
      {
        set: makeSet('Only'),
        members: [],
      },
    ])) as unknown[]
    const many = JSON.parse(serializeCategorySetsJSON([
      {
        set: makeSet('Only'),
        members: [],
      },
      {
        set: makeSet('Second'),
        members: [],
      },
    ])) as unknown[]

    expect(one).toHaveLength(1)
    expect(many).toHaveLength(2)
    expect(many[0]).toEqual(one[0])
  })

  it('accepts a set naming a category that does not exist — resolution happens on import', () => {
    const { rows, errors } = parseCategorySetsJSON(JSON.stringify([
      {
        name: 'Konkurs',
        dimensions: [
          {
            name: 'Categories',
            categories: ['Ghost category'],
          },
        ],
      },
    ]))

    expect(errors).toEqual([])
    expect(rows[0].dimensions[0].categories).toEqual(['Ghost category'])
  })

  it('reports a broken element by index and imports the rest', () => {
    const { rows, errors } = parseCategorySetsJSON(JSON.stringify([
      {
        name: 'Good',
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
      },
      {
        name: '',
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
      },
      {
        dimensions: [
          {
            name: 'Categories',
            categories: ['A'],
          },
        ],
      },
      {
        name: 'Also good',
        dimensions: [
          {
            name: 'Categories',
            categories: ['A'],
          },
        ],
      },
    ]))

    expect(rows.map(r => r.name)).toEqual(['Good', 'Also good'])
    expect(errors.map(e => e.index)).toEqual([1, 2])
  })

  it('reports a set name repeated inside the file', () => {
    const { rows, errors } = parseCategorySetsJSON(JSON.stringify([
      {
        name: 'Twin',
        dimensions: [
          {
            name: 'Categories',
            categories: ['A'],
          },
        ],
      },
      {
        name: 'Twin',
        dimensions: [
          {
            name: 'Categories',
            categories: ['B'],
          },
        ],
      },
    ]))

    expect(rows).toHaveLength(1)
    expect(errors).toEqual([
      { index: 1, message: 'Duplicate set "Twin" in the file' },
    ])
  })
})

describe('category set value limitations', () => {
  it('reads a Phase 2 file without the field as an empty list', () => {
    const { rows, errors } = parseCategorySetsJSON(JSON.stringify([
      {
        name: 'Pre-Phase-3',
        dimensions: [
          {
            name: 'Categories',
            categories: ['A'],
          },
        ],
      },
    ]))

    expect(errors).toEqual([])
    expect(rows[0].valueLimitations).toEqual([])
  })

  it('survives a round trip with exceptions and multiValue intact', () => {
    const limitations: FieldLimitation[] = [
      {
        name: 'work',
        selfLimit: 3,
        multiValue: 'first',
        otherValuesLimit: [
          { name: 'grouping', limit: 1, multiValue: 'all' },
        ],
        exceptions: [
          { value: 'Puella Magi Madoka Magica', selfLimit: 4 },
        ],
      },
    ]

    const original = serializeCategorySetsJSON([
      {
        set: {
          ...makeSet('Konkurs 2026'),
          valueLimitations: limitations,
        },
        members: [],
      },
    ])
    const { rows, errors } = parseCategorySetsJSON(original)

    expect(errors).toEqual([])
    expect(rows[0].valueLimitations).toEqual(limitations)
  })

  it('reports a duplicate limitation name inside one set as a row error', () => {
    const { rows, errors } = parseCategorySetsJSON(JSON.stringify([
      {
        name: 'Konkurs',
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
        valueLimitations: [
          { name: 'work', selfLimit: 3 },
          { name: 'work', selfLimit: 1 },
        ],
      },
      {
        name: 'Also good',
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
      },
    ]))

    expect(rows.map(r => r.name)).toEqual(['Also good'])
    expect(errors).toEqual([
      { index: 0, message: 'Duplicate value limitation "work" in set "Konkurs"' },
    ])
  })

  it('reports a duplicate pair limit name inside one entry as a row error', () => {
    const { rows, errors } = parseCategorySetsJSON(JSON.stringify([
      {
        name: 'Konkurs',
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
        valueLimitations: [
          {
            name: 'work',
            selfLimit: 3,
            otherValuesLimit: [
              { name: 'grouping', limit: 1 },
              { name: 'grouping', limit: 2 },
            ],
          },
        ],
      },
      {
        name: 'Also good',
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
      },
    ]))

    expect(rows.map(r => r.name)).toEqual(['Also good'])
    expect(errors).toEqual([
      { index: 0, message: 'Duplicate pair limit "grouping" in value limitation "work" of set "Konkurs"' },
    ])
  })

  it('rejects an unknown key inside a limitation as a row error, importing the rest of the sets', () => {
    const { rows, errors } = parseCategorySetsJSON(JSON.stringify([
      {
        name: 'Broken',
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
        valueLimitations: [
          { name: 'work', selfLimit: 3, typo: true },
        ],
      },
      {
        name: 'Good',
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
      },
    ]))

    expect(rows.map(r => r.name)).toEqual(['Good'])
    expect(errors).toHaveLength(1)
    expect(errors[0].index).toBe(0)
  })

  it('loads the human-written v5 example structure without error — the format contract', () => {
    // Pasted from `.claude/.plans/Harmonify v5 - human written base.md`, key `valuesLimitations`.
    const exampleFromDoc = [
      {
        name: 'work',
        selfLimit: 3,
        otherValuesLimit: [
          {
            name: 'grouping',
            limit: 1,
            exceptions: [
              { value: 'op', limit: 2 },
            ],
          },
        ],
        exceptions: [
          { value: 'Urusei Yatsura', selfLimit: 2 },
          {
            value: 'Puella Magi Madoka Magica',
            selfLimit: 4,
            otherValuesLimit: [
              {
                name: 'grouping',
                limit: 2,
                exceptions: [
                  { value: 'ost', limit: 1 },
                ],
              },
            ],
          },
        ],
      },
    ]

    const { rows, errors } = parseCategorySetsJSON(JSON.stringify([
      {
        name: 'From the doc',
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
        valueLimitations: exampleFromDoc,
      },
    ]))

    expect(errors).toEqual([])
    expect(rows[0].valueLimitations).toEqual(exampleFromDoc)
  })
})

describe('category set minimum distances', () => {
  it('reads a file written before the field existed as an empty list', () => {
    const { rows, errors } = parseCategorySetsJSON(JSON.stringify([
      {
        name: 'Pre-Phase-4',
        dimensions: [
          {
            name: 'Categories',
            categories: ['A'],
          },
        ],
      },
    ]))

    expect(errors).toEqual([])
    expect(rows[0].minDistances).toEqual([])
  })

  it('survives a round trip', () => {
    const minDistances: FieldMinDistance[] = [
      { name: 'album', distance: 3 },
      { name: 'work', distance: 5 },
    ]

    const original = serializeCategorySetsJSON([
      {
        set: {
          ...makeSet('Konkurs 2026'),
          minDistances,
        },
        members: [],
      },
    ])
    const { rows, errors } = parseCategorySetsJSON(original)

    expect(errors).toEqual([])
    expect(rows[0].minDistances).toEqual(minDistances)
  })

  it('reports a duplicate field name inside one set as a row error', () => {
    // Two entries for `work` are two answers to one question, not a sum — the same reading a
    // repeated value limitation gets.
    const { rows, errors } = parseCategorySetsJSON(JSON.stringify([
      {
        name: 'Konkurs',
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
        minDistances: [
          { name: 'work', distance: 5 },
          { name: 'work', distance: 2 },
        ],
      },
      {
        name: 'Also good',
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
      },
    ]))

    expect(rows.map(r => r.name)).toEqual(['Also good'])
    expect(errors).toEqual([
      { index: 0, message: 'Duplicate minimum distance "work" in set "Konkurs"' },
    ])
  })

  it('rejects a distance below two as a row error, importing the rest of the sets', () => {
    // `distance: 1` blocks nothing at all, so it is as much of a mistake as 0 — the file must not
    // carry a rule that cannot do anything.
    const { rows, errors } = parseCategorySetsJSON(JSON.stringify([
      {
        name: 'Zero',
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
        minDistances: [
          { name: 'work', distance: 0 },
        ],
      },
      {
        name: 'One',
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
        minDistances: [
          { name: 'work', distance: 1 },
        ],
      },
      {
        name: 'Also good',
        dimensions: [
          { name: 'Categories', categories: [] },
        ],
      },
    ]))

    expect(rows.map(r => r.name)).toEqual(['Also good'])
    expect(errors.map(e => e.index)).toEqual([0, 1])
    // The row error has to name the field and say what is wrong, not just fail.
    expect(errors[1].message).toContain('minDistances.0.distance')
    expect(errors[1].message).toContain('at least 2')
  })
})
