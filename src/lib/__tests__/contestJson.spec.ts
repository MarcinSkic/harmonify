import type { ParsedCategorySet } from '../contestJson'
import type { Category, CategoryDimension, CategorySet, FieldLimitation, FieldMinDistance } from '@/db/schemas'
import { describe, expect, it } from 'vitest'
import { categorySetFileName, parseCategorySetsJSON, serializeCategorySetsJSON } from '../contestJson'

const MATCH: Category['match'] = {
  all: [
    {
      is: { grouping: 'op' },
    },
  ],
}

function makeCategory(displayName: string, overrides: Partial<Category> = {}): Category {
  return {
    id: crypto.randomUUID(),
    displayName,
    match: MATCH,
    multiplier: 1,
    ...overrides,
  }
}

function makeDimension(name: string, overrides: Partial<CategoryDimension> = {}): CategoryDimension {
  return {
    id: crypto.randomUUID(),
    name,
    optional: false,
    skipMultiplier: 1,
    categories: [],
    ...overrides,
  }
}

function makeSet(name: string, overrides: Partial<CategorySet> = {}): CategorySet {
  return {
    id: crypto.randomUUID(),
    name,
    dimensions: [
      makeDimension('Categories'),
    ],
    basePoints: 10,
    valueLimitations: [],
    minDistances: [],
    createdAt: 1,
    ...overrides,
  }
}

function parse(sets: unknown) {
  return parseCategorySetsJSON(JSON.stringify(sets))
}

/** A valid set as a file holds it, with one dimension of the given categories. */
function fileSet(name: string, categories: unknown[] = [], rest: Record<string, unknown> = {}) {
  return {
    name,
    dimensions: [
      { name: 'Categories', categories },
    ],
    ...rest,
  }
}

/** Puts parsed rows back into the stored shape, the way an import does. */
function stored(row: ParsedCategorySet): CategorySet {
  return makeSet(row.name, {
    ...row,
    dimensions: row.dimensions.map(dimension => makeDimension(dimension.name, {
      ...dimension,
      categories: dimension.categories.map(category => makeCategory(category.displayName, category)),
    })),
  })
}

describe('category sets', () => {
  it('writes whole sets in display order, without ids and timestamps, and reads them back', () => {
    const json = serializeCategorySetsJSON([
      makeSet('Konkurs 2026', {
        basePoints: 50,
        dimensions: [
          makeDimension('Difficulty', {
            categories: [
              makeCategory('Hard', { description: 'Rarely heard', multiplier: 1.5 }),
              makeCategory('Easy'),
            ],
          }),
          makeDimension('Genre', {
            categories: [
              makeCategory('Action'),
            ],
          }),
        ],
      }),
    ])

    const expected = {
      name: 'Konkurs 2026',
      basePoints: 50,
      dimensions: [
        {
          name: 'Difficulty',
          categories: [
            {
              displayName: 'Hard',
              description: 'Rarely heard',
              multiplier: 1.5,
              match: MATCH,
            },
            { displayName: 'Easy', multiplier: 1, match: MATCH },
          ],
        },
        {
          name: 'Genre',
          categories: [
            { displayName: 'Action', multiplier: 1, match: MATCH },
          ],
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
    const dimensions = [
      makeDimension('Decade'),
      makeDimension('Popularity', { optional: true, skipMultiplier: 1.3 }),
      makeDimension('Blind', { optional: true }),
      // Left mandatory after its multiplier was set — the value is kept, not lost on export.
      makeDimension('Mandatory', { skipMultiplier: 0.5 }),
    ]

    const json = serializeCategorySetsJSON([
      makeSet('Filmy', { dimensions }),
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
    expect(rows[0].dimensions).toEqual(dimensions.map(({ id: _, ...dimension }) => dimension))
  })

  it('uses the same shape for one set and for many', () => {
    const one = JSON.parse(serializeCategorySetsJSON([
      makeSet('Only'),
    ])) as unknown[]
    const many = JSON.parse(serializeCategorySetsJSON([
      makeSet('Only'),
      makeSet('Second'),
    ])) as unknown[]

    expect(one).toHaveLength(1)
    expect(many).toHaveLength(2)
    expect(many[0]).toEqual(one[0])
  })

  it('fills in what a hand-written file leaves out and trims the names', () => {
    const { rows, errors } = parse([
      {
        name: ' Short ',
        dimensions: [
          {
            name: ' Genre ',
            categories: [
              { displayName: ' Action ', match: MATCH },
            ],
          },
        ],
      },
    ])

    expect(errors).toEqual([])
    expect(rows).toEqual([
      {
        name: 'Short',
        basePoints: 10,
        dimensions: [
          {
            name: 'Genre',
            optional: false,
            skipMultiplier: 1,
            categories: [
              { displayName: 'Action', multiplier: 1, match: MATCH },
            ],
          },
        ],
        valueLimitations: [],
        minDistances: [],
      },
    ])
  })
})

describe('category round trip', () => {
  const matches: Category['match'][] = [
    MATCH,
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
    // The acceptance-criterion predicate: two conditions on two fields.
    {
      all: [
        {
          is: { grouping: 'op' },
        },
        {
          gt: { popularity: 2 },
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
    const original = serializeCategorySetsJSON([
      makeSet('Konkurs', {
        dimensions: [
          makeDimension('Categories', {
            categories: [
              makeCategory('Category', { match }),
            ],
          }),
        ],
      }),
    ])
    const { rows, errors } = parseCategorySetsJSON(original)

    expect(errors).toEqual([])
    expect(rows[0].dimensions[0].categories[0].match).toEqual(match)
    expect(serializeCategorySetsJSON(rows.map(stored))).toBe(original)
  })
})

describe('broken entries', () => {
  it('reports a broken set by index and leaves it out whole, importing the rest', () => {
    const { rows, errors } = parse([
      fileSet('Good'),
      fileSet(''),
      { dimensions: fileSet('x').dimensions },
      fileSet('One bad category', [
        { displayName: 'Fine', match: MATCH },
        { displayName: 'No match at all' },
      ]),
      fileSet('Also good'),
    ])

    expect(rows.map(r => r.name)).toEqual(['Good', 'Also good'])
    expect(errors.map(e => e.index)).toEqual([1, 2, 3])
    expect(errors[2].message).toMatch(/^dimensions\.0\.categories\.1\.match: /)
  })

  it.each([
    [
      'mixes two operators',
      {
        is: { grouping: 'op' },
        gt: { popularity: 2 },
      },
    ],
    [
      'names two fields',
      {
        is: { grouping: 'op', mood: 'happy' },
      },
    ],
    [
      'has a numeric operand written as a string',
      {
        gt: { popularity: '2' },
      },
    ],
  ])('rejects a condition that %s', (_, condition) => {
    const { rows, errors } = parse([
      fileSet('Konkurs', [
        {
          displayName: 'Broken',
          match: {
            all: [condition],
          },
        },
      ]),
    ])

    expect(rows).toEqual([])
    expect(errors).toHaveLength(1)
  })

  it('rejects an unknown key at every level instead of dropping it', () => {
    const { rows, errors } = parse([
      fileSet('Set', [], { basepoints: 50 }),
      {
        name: 'Dimension',
        dimensions: [
          {
            name: 'Categories',
            categories: [],
            skipMultipler: 2,
          },
        ],
      },
      fileSet('Category', [
        { displayName: 'Old points', points: 20, match: MATCH },
      ]),
      fileSet('Limitation', [], {
        valueLimitations: [
          { name: 'work', selfLimit: 3, typo: true },
        ],
      }),
      fileSet('Good'),
    ])

    expect(rows.map(r => r.name)).toEqual(['Good'])
    expect(errors.map(e => e.index)).toEqual([0, 1, 2, 3])
    expect(errors[2].message).toMatch(/^dimensions\.0\.categories\.0: .*points/)
  })

  it('names the problem when categories are only names, as in older files', () => {
    const { rows, errors } = parse([
      fileSet('Old', ['Easy']),
      {
        name: 'Older',
        categories: ['Easy'],
      },
    ])

    expect(rows).toEqual([])
    expect(errors).toEqual([
      {
        index: 0,
        message: 'dimensions.0.categories.0: Expected a whole category, got only the name "Easy" — files from before sets owned their categories are not supported',
      },
      { index: 1, message: '`categories` was replaced by `dimensions`' },
    ])
  })

  it('recognizes a categories file of an older version', () => {
    const { rows, errors } = parse([
      { displayName: 'Easy', multiplier: 0.5, match: MATCH },
    ])

    expect(rows).toEqual([])
    expect(errors).toEqual([
      {
        index: 0,
        message: 'This is a categories file from an older version — categories are now part of a category set',
      },
    ])
  })

  it('rejects non-positive multipliers and a non-boolean optional', () => {
    const { rows, errors } = parse([
      {
        name: 'Zero skip',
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
      fileSet('Zero multiplier', [
        { displayName: 'Free', multiplier: 0, match: MATCH },
      ]),
    ])

    expect(rows).toEqual([])
    expect(errors[0].message).toMatch(/^dimensions\.0\.skipMultiplier: /)
    expect(errors[1].message).toMatch(/^dimensions\.0\.optional: /)
    expect(errors[2].message).toMatch(/^dimensions\.0\.categories\.0\.multiplier: /)
  })

  it('rejects missing and repeated dimensions and a category name repeated anywhere in the set', () => {
    const [a, b] = [
      { displayName: 'A', match: MATCH },
      { displayName: 'B', match: MATCH },
    ]
    const { rows, errors } = parse([
      { name: 'No dimensions', dimensions: [] },
      {
        name: 'Twin dimensions',
        dimensions: [
          {
            name: 'Genre',
            categories: [a],
          },
          {
            name: 'Genre',
            categories: [b],
          },
        ],
      },
      {
        name: 'Shared category',
        dimensions: [
          {
            name: 'Difficulty',
            categories: [a],
          },
          {
            name: 'Genre',
            categories: [b, a],
          },
        ],
      },
      fileSet('Repeat', [
        a,
        { ...a, displayName: 'A ' },
      ]),
      // The same name in another set is a different category.
      fileSet('Fine', [a, b]),
    ])

    expect(rows.map(r => r.name)).toEqual(['Fine'])
    expect(errors).toEqual([
      { index: 0, message: 'dimensions: A set needs at least one dimension' },
      { index: 1, message: 'Duplicate dimension "Genre" in set "Twin dimensions"' },
      { index: 2, message: 'Category "A" is in both dimensions "Difficulty" and "Genre" of set "Shared category"' },
      { index: 3, message: 'Category "A" is repeated in dimension "Categories" of set "Repeat"' },
    ])
  })

  it('reports a set name repeated inside the file', () => {
    const { rows, errors } = parse([
      fileSet('Twin'),
      fileSet('Twin'),
    ])

    expect(rows).toHaveLength(1)
    expect(errors).toEqual([
      { index: 1, message: 'Duplicate set "Twin" in the file' },
    ])
  })

  it('throws on text that is not a JSON array', () => {
    expect(() => parseCategorySetsJSON('displayName,tagFilter\nOST,ost')).toThrow(/JSON parse error/)
    expect(() => parseCategorySetsJSON('{"name":"Konkurs"}')).toThrow(/array/)
  })
})

describe('category set value limitations', () => {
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

    const { rows, errors } = parseCategorySetsJSON(serializeCategorySetsJSON([
      makeSet('Konkurs 2026', { valueLimitations: limitations }),
    ]))

    expect(errors).toEqual([])
    expect(rows[0].valueLimitations).toEqual(limitations)
  })

  it('reports a duplicate limitation and a duplicate pair inside one entry', () => {
    const { rows, errors } = parse([
      fileSet('Konkurs', [], {
        valueLimitations: [
          { name: 'work', selfLimit: 3 },
          { name: 'work', selfLimit: 1 },
        ],
      }),
      fileSet('Pairs', [], {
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
      }),
      fileSet('Also good'),
    ])

    expect(rows.map(r => r.name)).toEqual(['Also good'])
    expect(errors).toEqual([
      { index: 0, message: 'Duplicate value limitation "work" in set "Konkurs"' },
      { index: 1, message: 'Duplicate pair limit "grouping" in value limitation "work" of set "Pairs"' },
    ])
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

    const { rows, errors } = parse([
      fileSet('From the doc', [], { valueLimitations: exampleFromDoc }),
    ])

    expect(errors).toEqual([])
    expect(rows[0].valueLimitations).toEqual(exampleFromDoc)
  })
})

describe('category set minimum distances', () => {
  it('survives a round trip', () => {
    const minDistances: FieldMinDistance[] = [
      { name: 'album', distance: 3 },
      { name: 'work', distance: 5 },
    ]

    const { rows, errors } = parseCategorySetsJSON(serializeCategorySetsJSON([
      makeSet('Konkurs 2026', { minDistances }),
    ]))

    expect(errors).toEqual([])
    expect(rows[0].minDistances).toEqual(minDistances)
  })

  it('reports a duplicate field name inside one set', () => {
    // Two entries for `work` are two answers to one question, not a sum — the same reading a
    // repeated value limitation gets.
    const { rows, errors } = parse([
      fileSet('Konkurs', [], {
        minDistances: [
          { name: 'work', distance: 5 },
          { name: 'work', distance: 2 },
        ],
      }),
      fileSet('Also good'),
    ])

    expect(rows.map(r => r.name)).toEqual(['Also good'])
    expect(errors).toEqual([
      { index: 0, message: 'Duplicate minimum distance "work" in set "Konkurs"' },
    ])
  })

  it.each([0, 1])('rejects a distance of %i, which blocks nothing', (distance) => {
    const { rows, errors } = parse([
      fileSet('Konkurs', [], {
        minDistances: [
          { name: 'work', distance },
        ],
      }),
      fileSet('Also good'),
    ])

    expect(rows.map(r => r.name)).toEqual(['Also good'])
    // The error has to name the field and say what is wrong, not just fail.
    expect(errors[0].message).toContain('minDistances.0.distance')
    expect(errors[0].message).toContain('at least 2')
  })
})

describe('categorySetFileName', () => {
  it.each([
    ['Konkurs żółty 2026', 'Konkurs żółty 2026.json'],
    ['Anime: OP/ED?', 'Anime- OP-ED-.json'],
    ['   ', 'category-set.json'],
  ])('names the file of %j', (name, file) => {
    expect(categorySetFileName(name)).toBe(file)
  })
})
