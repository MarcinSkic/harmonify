import type { Track } from '@/db/schemas'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db'
import { parseCategorySetsJSON, serializeCategorySetsJSON } from '@/lib/categoryJson'
import { LibraryService } from '../.'

function makeTrack(overrides: Partial<Omit<Track, 'id' | 'createdAt'>> = {}): Omit<Track, 'id' | 'createdAt'> {
  return {
    sourceId: 'src-1',
    name: 'Test Track',
    artists: ['Artist A'],
    durationMs: 180000,
    albumName: 'Album X',
    tags: [],
    playlistIds: [],
    metadataSource: 'manual',
    playbackRange: null,
    enabledByPlaylist: {},
    ...overrides,
  }
}

beforeEach(async () => {
  await db.tracks.clear()
  await db.playlists.clear()
})

describe('playlists', () => {
  it('should add and retrieve a playlist', async () => {
    const id = await LibraryService.addPlaylist({ name: 'My Playlist', source: 'manual' })
    const playlists = await LibraryService.getAllPlaylists()
    expect(playlists).toHaveLength(1)
    expect(playlists[0].id).toBe(id)
    expect(playlists[0].name).toBe('My Playlist')
    expect(playlists[0].source).toBe('manual')
    expect(playlists[0].createdAt).toBeGreaterThan(0)
  })

  it('should update a playlist', async () => {
    const id = await LibraryService.addPlaylist({ name: 'Old', source: 'manual' })
    await LibraryService.updatePlaylist(id, { name: 'New' })
    const playlists = await LibraryService.getAllPlaylists()
    expect(playlists[0].name).toBe('New')
  })

  it('should delete a playlist and clean up track references', async () => {
    const playlistId = await LibraryService.addPlaylist({ name: 'To Delete', source: 'manual' })
    const otherPlaylistId = await LibraryService.addPlaylist({ name: 'Other', source: 'manual' })

    await LibraryService.addTrack(makeTrack({
      name: 'Track in both',
      playlistIds: [playlistId, otherPlaylistId],
    }))
    await LibraryService.addTrack(makeTrack({
      name: 'Track only in deleted',
      playlistIds: [playlistId],
    }))

    await LibraryService.deletePlaylist(playlistId)

    const playlists = await LibraryService.getAllPlaylists()
    expect(playlists).toHaveLength(1)
    expect(playlists[0].name).toBe('Other')

    const tracks = await db.tracks.toArray()
    expect(tracks).toHaveLength(1)
    expect(tracks[0].name).toBe('Track in both')
    expect(tracks[0].playlistIds).toEqual([otherPlaylistId])
  })
})

describe('tracks', () => {
  it('should add and retrieve a track', async () => {
    const id = await LibraryService.addTrack(makeTrack({ name: 'My Track' }))
    const track = await db.tracks.get(id)
    expect(track).toBeDefined()
    expect(track!.name).toBe('My Track')
    expect(track!.createdAt).toBeGreaterThan(0)
  })

  it('should bulk add tracks', async () => {
    await LibraryService.addTracks([
      makeTrack({ name: 'Track 1', sourceId: 'a' }),
      makeTrack({ name: 'Track 2', sourceId: 'b' }),
      makeTrack({ name: 'Track 3', sourceId: 'c' }),
    ])
    const tracks = await db.tracks.toArray()
    expect(tracks).toHaveLength(3)
  })

  it('should update a track', async () => {
    const id = await LibraryService.addTrack(makeTrack())
    await LibraryService.updateTrack(id, { name: 'Updated' })
    const track = await db.tracks.get(id)
    expect(track!.name).toBe('Updated')
  })

  it('should delete a track', async () => {
    const id = await LibraryService.addTrack(makeTrack())
    await LibraryService.deleteTrack(id)
    const track = await db.tracks.get(id)
    expect(track).toBeUndefined()
  })

  it('should query tracks by playlist', async () => {
    const playlistId = await LibraryService.addPlaylist({ name: 'P1', source: 'manual' })
    const otherId = await LibraryService.addPlaylist({ name: 'P2', source: 'manual' })

    await LibraryService.addTrack(makeTrack({
      name: 'In P1',
      playlistIds: [playlistId],
      sourceId: 'a',
    }))
    await LibraryService.addTrack(makeTrack({
      name: 'In P2',
      playlistIds: [otherId],
      sourceId: 'b',
    }))
    await LibraryService.addTrack(makeTrack({
      name: 'In both',
      playlistIds: [playlistId, otherId],
      sourceId: 'c',
    }))

    const tracks = await LibraryService.getTracksByPlaylist(playlistId)
    expect(tracks).toHaveLength(2)
    expect(tracks.map(t => t.name).sort()).toEqual(['In P1', 'In both'])
  })

  it('should query tracks by tag', async () => {
    await LibraryService.addTrack(makeTrack({
      name: 'Tagged',
      tags: ['rock', 'metal'],
      sourceId: 'a',
    }))
    await LibraryService.addTrack(makeTrack({
      name: 'Other',
      tags: ['pop'],
      sourceId: 'b',
    }))

    const rockTracks = await LibraryService.getTracksByTag('rock')
    expect(rockTracks).toHaveLength(1)
    expect(rockTracks[0].name).toBe('Tagged')
  })
})

describe('tags', () => {
  it('should return all unique tags sorted', async () => {
    await LibraryService.addTrack(makeTrack({
      tags: ['rock', 'metal'],
      sourceId: 'a',
    }))
    await LibraryService.addTrack(makeTrack({
      tags: ['pop', 'rock'],
      sourceId: 'b',
    }))

    const tags = await LibraryService.getAllTags()
    expect(tags).toEqual(['metal', 'pop', 'rock'])
  })

  it('should return empty array when no tracks', async () => {
    const tags = await LibraryService.getAllTags()
    expect(tags).toEqual([])
  })
})

describe('importCategories', () => {
  beforeEach(async () => {
    await db.categories.clear()
  })

  it('overwrites a category stored under the same display name and clears fields the file drops', async () => {
    await db.categories.add({
      id: crypto.randomUUID(),
      displayName: 'OST',
      match: {
        all: [
          {
            is: { grouping: 'ost' },
          },
        ],
      },
      description: 'old',
      multiplier: 0.5,
      createdAt: 1,
    })

    const result = await LibraryService.importCategories([
      {
        displayName: 'OST',
        match: {
          any: [
            {
              gt: { popularity: 2 },
            },
          ],
        },
      },
      {
        displayName: 'Anime OP',
        match: {
          all: [
            {
              is: { grouping: 'op' },
            },
          ],
        },
        multiplier: 2,
      },
    ])

    expect(result).toEqual({ created: 1, updated: 1 })

    const stored = await LibraryService.getAllCategories()
    const overwritten = stored.find(c => c.displayName === 'OST')!
    expect(overwritten.match).toEqual({
      any: [
        {
          gt: { popularity: 2 },
        },
      ],
    })
    // A file that drops `multiplier` resets it to the default, it does not delete it.
    expect(overwritten.multiplier).toBe(1)
    expect(overwritten.description).toBeUndefined()
    // The row keeps its identity, so category set members still point at it.
    expect(overwritten.createdAt).toBe(1)
    expect(stored.find(c => c.displayName === 'Anime OP')!.multiplier).toBe(2)
  })
})

describe('setCategorySetValueLimitations', () => {
  beforeEach(async () => {
    await db.categorySets.clear()
  })

  it('rejects a duplicate name with an error and leaves the stored row unchanged', async () => {
    const id = await LibraryService.addCategorySet('Konkurs')

    await expect(LibraryService.setCategorySetValueLimitations(id, [
      { name: 'work', selfLimit: 3 },
      { name: 'work', selfLimit: 1 },
    ])).rejects.toThrow(/work/)

    const stored = (await db.categorySets.get(id))!
    expect(stored.valueLimitations).toEqual([])
  })

  it('rejects a duplicate pair limit name inside one entry and leaves the stored row unchanged', async () => {
    const id = await LibraryService.addCategorySet('Konkurs')

    await expect(LibraryService.setCategorySetValueLimitations(id, [
      {
        name: 'work',
        selfLimit: 3,
        otherValuesLimit: [
          { name: 'grouping', limit: 1 },
          { name: 'grouping', limit: 2 },
        ],
      },
    ])).rejects.toThrow(/grouping/)

    const stored = (await db.categorySets.get(id))!
    expect(stored.valueLimitations).toEqual([])
  })

  it('sorts the stored entries by name regardless of input order', async () => {
    const id = await LibraryService.addCategorySet('Konkurs')

    await LibraryService.setCategorySetValueLimitations(id, [
      { name: 'work', selfLimit: 3 },
      { name: 'album', selfLimit: 2 },
      { name: 'grouping', selfLimit: 1 },
    ])

    const stored = (await db.categorySets.get(id))!
    expect(stored.valueLimitations.map(l => l.name)).toEqual(['album', 'grouping', 'work'])
  })
})

describe('setCategorySetMinDistances', () => {
  beforeEach(async () => {
    await db.categorySets.clear()
  })

  it('rejects a duplicate name with an error and leaves the stored row unchanged', async () => {
    const id = await LibraryService.addCategorySet('Konkurs')

    await expect(LibraryService.setCategorySetMinDistances(id, [
      { name: 'work', distance: 5 },
      { name: 'work', distance: 2 },
    ])).rejects.toThrow(/work/)

    const stored = (await db.categorySets.get(id))!
    expect(stored.minDistances).toEqual([])
  })

  it('sorts the stored entries by name regardless of input order', async () => {
    const id = await LibraryService.addCategorySet('Konkurs')

    await LibraryService.setCategorySetMinDistances(id, [
      { name: 'work', distance: 5 },
      { name: 'album', distance: 2 },
      { name: 'grouping', distance: 4 },
    ])

    const stored = (await db.categorySets.get(id))!
    expect(stored.minDistances.map(d => d.name)).toEqual(['album', 'grouping', 'work'])
  })
})

describe('importCategorySets', () => {
  beforeEach(async () => {
    await db.categorySets.clear()
    await db.categorySetMembers.clear()
  })

  it('replaces both rule arrays of an existing set with what the file says', async () => {
    // An import is an overwrite, and it has to overwrite both arrays: replacing only the
    // proportions would leave the set as a mix of the file's limits and the spacing it had before.
    const id = await LibraryService.addCategorySet('Konkurs')
    await LibraryService.setCategorySetValueLimitations(id, [
      { name: 'work', selfLimit: 3 },
    ])
    await LibraryService.setCategorySetMinDistances(id, [
      { name: 'work', distance: 5 },
    ])

    // No category names in the row, so this cannot land in the "unknown category, leave the set
    // alone" branch — the set really is rewritten here.
    const result = await LibraryService.importCategorySets([
      {
        name: 'Konkurs',
        basePoints: 10,
        dimensions: [
          {
            name: 'Categories',
            optional: false,
            skipMultiplier: 1,
            categories: [],
          },
        ],
        valueLimitations: [
          { name: 'album', selfLimit: 1 },
        ],
        minDistances: [
          { name: 'album', distance: 3 },
        ],
      },
    ])

    expect(result.created).toBe(0)
    expect(result.updated).toBe(1)
    expect(result.unchangedSets).toEqual([])

    const stored = (await db.categorySets.get(id))!
    expect(stored.valueLimitations).toEqual([
      { name: 'album', selfLimit: 1 },
    ])
    expect(stored.minDistances).toEqual([
      { name: 'album', distance: 3 },
    ])
  })

  it('carries the distances of a new set in from the file', async () => {
    const result = await LibraryService.importCategorySets([
      {
        name: 'Fresh',
        basePoints: 10,
        dimensions: [
          {
            name: 'Categories',
            optional: false,
            skipMultiplier: 1,
            categories: [],
          },
        ],
        valueLimitations: [],
        minDistances: [
          { name: 'work', distance: 5 },
        ],
      },
    ])

    expect(result.created).toBe(1)

    const stored = (await db.categorySets.where('name').equals('Fresh').first())!
    expect(stored.minDistances).toEqual([
      { name: 'work', distance: 5 },
    ])
  })
})

describe('category set dimensions', () => {
  beforeEach(async () => {
    await db.categorySets.clear()
    await db.categorySetMembers.clear()
  })

  async function membersOf(setId: string) {
    return LibraryService.getMembersForSet(setId)
  }

  it('creates a set with one dimension and 10 base points', async () => {
    const id = await LibraryService.addCategorySet('Konkurs')

    const stored = (await db.categorySets.get(id))!
    expect(stored.basePoints).toBe(10)
    expect(stored.dimensions).toHaveLength(1)
    expect(stored.dimensions[0].name).toBe('Categories')
  })

  it('updates base points and rejects a non-positive value', async () => {
    const id = await LibraryService.addCategorySet('Konkurs')

    await LibraryService.updateCategorySet(id, { basePoints: 50 })
    expect((await db.categorySets.get(id))!.basePoints).toBe(50)

    await expect(LibraryService.updateCategorySet(id, { basePoints: 0 })).rejects.toThrow(/positive/)
    await expect(LibraryService.updateCategorySet(id, { basePoints: Number.NaN })).rejects.toThrow(/positive/)
    expect((await db.categorySets.get(id))!.basePoints).toBe(50)
  })

  it('adds and renames dimensions, rejecting empty and duplicate names', async () => {
    const id = await LibraryService.addCategorySet('Konkurs')

    const difficultyId = await LibraryService.addDimension(id, '  Difficulty  ')
    const stored = (await db.categorySets.get(id))!
    expect(stored.dimensions.map(d => d.name)).toEqual(['Categories', 'Difficulty'])
    expect(stored.dimensions[1].id).toBe(difficultyId)

    await expect(LibraryService.addDimension(id, ' ')).rejects.toThrow(/required/)
    await expect(LibraryService.addDimension(id, 'Difficulty')).rejects.toThrow(/Difficulty/)

    await LibraryService.updateDimension(id, stored.dimensions[0].id, { name: 'Genre' })
    await expect(LibraryService.updateDimension(id, difficultyId, { name: 'Genre' })).rejects.toThrow(/Genre/)
    // Renaming a dimension to its own name is not a collision with itself.
    await LibraryService.updateDimension(id, difficultyId, { name: 'Difficulty' })

    expect((await db.categorySets.get(id))!.dimensions.map(d => d.name)).toEqual(['Genre', 'Difficulty'])
  })

  it('creates mandatory ×1 dimensions and updates optionality and the skip multiplier', async () => {
    const id = await LibraryService.addCategorySet('Konkurs')
    const firstId = (await db.categorySets.get(id))!.dimensions[0].id
    const popularityId = await LibraryService.addDimension(id, 'Popularity')
    expect((await db.categorySets.get(id))!.dimensions.map(d => [d.optional, d.skipMultiplier])).toEqual([
      [false, 1],
      [false, 1],
    ])

    await LibraryService.updateDimension(id, popularityId, { optional: true, skipMultiplier: 1.3 })
    // A patch touches only the fields it names — a rename keeps the optionality set above.
    await LibraryService.updateDimension(id, popularityId, { name: 'Popular?' })

    await expect(LibraryService.updateDimension(id, popularityId, { skipMultiplier: 0 })).rejects.toThrow(/positive/)
    await expect(LibraryService.updateDimension(id, popularityId, { skipMultiplier: Number.NaN })).rejects.toThrow(/positive/)
    await expect(LibraryService.updateDimension(id, crypto.randomUUID(), { optional: true })).rejects.toThrow(/does not exist/)

    expect((await db.categorySets.get(id))!.dimensions).toEqual([
      {
        id: firstId,
        name: 'Categories',
        optional: false,
        skipMultiplier: 1,
      },
      {
        id: popularityId,
        name: 'Popular?',
        optional: true,
        skipMultiplier: 1.3,
      },
    ])
  })

  it('removes a dimension with its members and refuses to remove the last one', async () => {
    const id = await LibraryService.addCategorySet('Konkurs')
    const firstId = (await db.categorySets.get(id))!.dimensions[0].id
    const secondId = await LibraryService.addDimension(id, 'Difficulty')
    const kept = crypto.randomUUID()
    const dropped = crypto.randomUUID()
    await LibraryService.addCategoryToSet(id, firstId, kept)
    await LibraryService.addCategoryToSet(id, secondId, dropped)

    await LibraryService.removeDimension(id, secondId)

    expect((await db.categorySets.get(id))!.dimensions.map(d => d.id)).toEqual([firstId])
    expect((await membersOf(id)).map(m => m.categoryId)).toEqual([kept])

    await expect(LibraryService.removeDimension(id, firstId)).rejects.toThrow(/last dimension/)
    expect((await db.categorySets.get(id))!.dimensions).toHaveLength(1)
    expect(await membersOf(id)).toHaveLength(1)
  })

  it('adds a category to a dimension with its order counted per dimension', async () => {
    const id = await LibraryService.addCategorySet('Konkurs')
    const firstId = (await db.categorySets.get(id))!.dimensions[0].id
    const secondId = await LibraryService.addDimension(id, 'Difficulty')
    const [a, b, c] = [
      crypto.randomUUID(),
      crypto.randomUUID(),
      crypto.randomUUID(),
    ]

    await LibraryService.addCategoryToSet(id, firstId, a)
    await LibraryService.addCategoryToSet(id, secondId, b)
    await LibraryService.addCategoryToSet(id, firstId, c)

    const members = await membersOf(id)
    expect(members.map(m => [m.categoryId, m.dimensionId, m.order])).toEqual([
      [a, firstId, 0],
      [c, firstId, 1],
      [b, secondId, 0],
    ])
  })

  it('keeps a category in one dimension only and rejects an unknown dimension', async () => {
    const id = await LibraryService.addCategorySet('Konkurs')
    const firstId = (await db.categorySets.get(id))!.dimensions[0].id
    const secondId = await LibraryService.addDimension(id, 'Difficulty')
    const category = crypto.randomUUID()

    await LibraryService.addCategoryToSet(id, firstId, category)
    await LibraryService.addCategoryToSet(id, secondId, category)
    await LibraryService.addCategoryToSet(id, firstId, category)

    const members = await membersOf(id)
    expect(members).toHaveLength(1)
    expect(members[0].dimensionId).toBe(firstId)

    await expect(LibraryService.addCategoryToSet(id, crypto.randomUUID(), crypto.randomUUID()))
      .rejects
      .toThrow(/does not exist/)
  })

  it('moves a category only within its own dimension', async () => {
    const id = await LibraryService.addCategorySet('Konkurs')
    const firstId = (await db.categorySets.get(id))!.dimensions[0].id
    const secondId = await LibraryService.addDimension(id, 'Difficulty')
    const [a, b, c] = [
      crypto.randomUUID(),
      crypto.randomUUID(),
      crypto.randomUUID(),
    ]
    await LibraryService.addCategoryToSet(id, firstId, a)
    await LibraryService.addCategoryToSet(id, firstId, b)
    await LibraryService.addCategoryToSet(id, secondId, c)

    await LibraryService.moveCategoryInSet(id, b, 'up')
    expect((await membersOf(id)).map(m => m.categoryId)).toEqual([b, a, c])

    // Last in its dimension, even though another dimension follows — nothing to swap with.
    await LibraryService.moveCategoryInSet(id, a, 'down')
    // First in its dimension, even though another dimension precedes it.
    await LibraryService.moveCategoryInSet(id, c, 'up')
    expect((await membersOf(id)).map(m => [m.categoryId, m.dimensionId, m.order])).toEqual([
      [b, firstId, 0],
      [a, firstId, 1],
      [c, secondId, 0],
    ])
  })
})

describe('category set JSON exchange', () => {
  beforeEach(async () => {
    await db.categories.clear()
    await db.categorySets.clear()
    await db.categorySetMembers.clear()
  })

  async function addNamedCategory(displayName: string) {
    return LibraryService.addCategory({
      displayName,
      match: {
        all: [
          {
            is: { grouping: displayName },
          },
        ],
      },
      multiplier: 1,
    })
  }

  async function dimensionsByName(setName: string) {
    const set = (await db.categorySets.where('name').equals(setName).first())!
    const members = await LibraryService.getMembersForSet(set.id)
    const categories = await db.categories.toArray()
    const nameOf = (id: string) => categories.find(c => c.id === id)!.displayName
    return {
      set,
      dimensions: set.dimensions.map(d => ({
        name: d.name,
        categories: members.filter(m => m.dimensionId === d.id).map(m => nameOf(m.categoryId)),
      })),
    }
  }

  it('recreates two dimensions and base points from an exported file', async () => {
    for (const name of ['Easy', 'Hard', 'Action', 'Series'])
      await addNamedCategory(name)

    const id = await LibraryService.addCategorySet('Konkurs')
    await LibraryService.updateCategorySet(id, { basePoints: 50 })
    const genreId = (await db.categorySets.get(id))!.dimensions[0].id
    await LibraryService.updateDimension(id, genreId, { name: 'Genre' })
    const difficultyId = await LibraryService.addDimension(id, 'Difficulty')
    const idOf = async (name: string) => (await db.categories.where('displayName').equals(name).first())!.id
    await LibraryService.addCategoryToSet(id, genreId, await idOf('Series'))
    await LibraryService.addCategoryToSet(id, genreId, await idOf('Action'))
    await LibraryService.addCategoryToSet(id, difficultyId, await idOf('Easy'))
    await LibraryService.addCategoryToSet(id, difficultyId, await idOf('Hard'))

    const json = serializeCategorySetsJSON(await LibraryService.exportAllCategorySets())
    const before = await dimensionsByName('Konkurs')

    // Reimport over a set that was flattened in the meantime: the file has to bring it back.
    await LibraryService.removeDimension(id, difficultyId)
    await LibraryService.updateCategorySet(id, { basePoints: 10 })
    const { rows, errors } = parseCategorySetsJSON(json)
    expect(errors).toEqual([])
    const result = await LibraryService.importCategorySets(rows)
    expect(result).toMatchObject({
      created: 0,
      updated: 1,
      unchangedSets: [],
      unknownCategories: [],
    })

    const after = await dimensionsByName('Konkurs')
    expect(after.set.basePoints).toBe(50)
    expect(after.dimensions).toEqual([
      {
        name: 'Genre',
        categories: ['Series', 'Action'],
      },
      {
        name: 'Difficulty',
        categories: ['Easy', 'Hard'],
      },
    ])
    expect(after.dimensions).toEqual(before.dimensions)
    // A dimension the set still had under the same name keeps its id.
    expect(after.set.dimensions[0].id).toBe(genreId)

    // Into an empty library the same file creates the set from scratch.
    await LibraryService.deleteCategorySet(id)
    expect((await LibraryService.importCategorySets(rows)).created).toBe(1)
    const created = await dimensionsByName('Konkurs')
    expect(created.set.basePoints).toBe(50)
    expect(created.dimensions).toEqual(before.dimensions)
  })

  it('restores optional dimensions and their skip multipliers from an exported file', async () => {
    const id = await LibraryService.addCategorySet('Konkurs')
    const decadeId = (await db.categorySets.get(id))!.dimensions[0].id
    await LibraryService.updateDimension(id, decadeId, { name: 'Decade' })
    const popularityId = await LibraryService.addDimension(id, 'Popularity')
    await LibraryService.updateDimension(id, popularityId, { optional: true, skipMultiplier: 1.3 })

    const { rows, errors } = parseCategorySetsJSON(serializeCategorySetsJSON(await LibraryService.exportAllCategorySets()))
    expect(errors).toEqual([])

    // The dimension keeps its id on reimport, but the file — not the stored row — decides its rules.
    await LibraryService.updateDimension(id, popularityId, { optional: false, skipMultiplier: 1 })
    await LibraryService.importCategorySets(rows)
    const settingsOf = async () => (await db.categorySets.where('name').equals('Konkurs').first())!
      .dimensions
      .map(({ name, optional, skipMultiplier }) => ({ name, optional, skipMultiplier }))
    const expected = [
      {
        name: 'Decade',
        optional: false,
        skipMultiplier: 1,
      },
      {
        name: 'Popularity',
        optional: true,
        skipMultiplier: 1.3,
      },
    ]
    expect(await settingsOf()).toEqual(expected)
    expect((await db.categorySets.get(id))!.dimensions[1].id).toBe(popularityId)

    // A set created from the file carries them too.
    await LibraryService.deleteCategorySet(id)
    expect((await LibraryService.importCategorySets(rows)).created).toBe(1)
    expect(await settingsOf()).toEqual(expected)
  })

  it('leaves an existing set untouched when a dimension names an unknown category', async () => {
    await addNamedCategory('Easy')
    const id = await LibraryService.addCategorySet('Konkurs')
    const dimensionId = (await db.categorySets.get(id))!.dimensions[0].id
    await LibraryService.addCategoryToSet(id, dimensionId, (await db.categories.toArray())[0].id)

    const result = await LibraryService.importCategorySets([
      {
        name: 'Konkurs',
        basePoints: 50,
        dimensions: [
          {
            name: 'Difficulty',
            optional: false,
            skipMultiplier: 1,
            categories: ['Easy'],
          },
          {
            name: 'Genre',
            optional: false,
            skipMultiplier: 1,
            categories: ['Ghost'],
          },
        ],
        valueLimitations: [],
        minDistances: [],
      },
    ])

    expect(result.unchangedSets).toEqual(['Konkurs'])
    expect(result.unknownCategories).toEqual(['Ghost'])
    const after = await dimensionsByName('Konkurs')
    expect(after.set.basePoints).toBe(10)
    expect(after.dimensions).toEqual([
      {
        name: 'Categories',
        categories: ['Easy'],
      },
    ])
  })
})
