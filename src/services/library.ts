import type { Category, CategoryDimension, CategorySet, CategorySetMember, FieldLimitation, FieldMinDistance, Playlist, Track, TrackAnnotation } from '@/db/schemas'
import type { CategorySetExportMember, ParsedCategory, ParsedCategorySet } from '@/lib/categoryJson'
import { db } from '@/db'
import { findDuplicateLimitationName, findDuplicateMinDistanceName, findLimitationWithDuplicatePair } from '@/lib/categoryJson'

type NewPlaylist = Omit<Playlist, 'id' | 'createdAt'>
type NewTrack = Omit<Track, 'id' | 'createdAt'>
type NewCategory = Omit<Category, 'id' | 'createdAt'>

// Playlists

export async function addPlaylist(data: NewPlaylist): Promise<string> {
  const id = crypto.randomUUID()
  await db.playlists.add({
    ...data,
    id,
    createdAt: Date.now(),
  })
  return id
}

export async function updatePlaylist(updatedPlaylistId: string, data: Partial<Omit<Playlist, 'id' | 'createdAt'>>): Promise<void> {
  await db.playlists.update(updatedPlaylistId, data)
}

export async function deletePlaylist(deletedPlaylistId: string): Promise<void> {
  await db.transaction('rw', db.playlists, db.tracks, async () => {
    await db.playlists.delete(deletedPlaylistId)

    const tracksOnDeletedPlaylist = await db.tracks.where('playlistIds').equals(deletedPlaylistId).toArray()
    for (const track of tracksOnDeletedPlaylist) {
      const existingPlaylists = track.playlistIds.filter(playlistId => playlistId !== deletedPlaylistId)
      if (existingPlaylists.length === 0)
        await db.tracks.delete(track.id)
      else
        await db.tracks.update(track.id, { playlistIds: existingPlaylists })
    }
  })
}

export async function getAllPlaylists(): Promise<Playlist[]> {
  return db.playlists.toArray()
}

// Tracks

export async function addTrack(data: NewTrack): Promise<string> {
  const id = crypto.randomUUID()
  await db.tracks.add({
    ...data,
    id,
    createdAt: Date.now(),
  })
  return id
}

export async function addTracks(tracks: NewTrack[]): Promise<void> {
  const now = Date.now()
  await db.tracks.bulkAdd(
    tracks.map(t => ({
      ...t,
      id: crypto.randomUUID(),
      createdAt: now,
    })),
  )
}

export async function addTracksDeduplicating(newTracks: NewTrack[]): Promise<void> {
  const existing = await db.tracks.toArray()
  const byAudioUrl = new Map(existing.filter(t => t.audioUrl).map(t => [t.audioUrl!, t]))
  const now = Date.now()

  await db.transaction('rw', db.tracks, async () => {
    for (const track of newTracks) {
      const dupe = track.audioUrl
        ? byAudioUrl.get(track.audioUrl)
        : undefined
      if (dupe) {
        const added = track.playlistIds.filter(pid => !dupe.playlistIds.includes(pid))
        if (added.length === 0)
          continue
        const newEnabledByPlaylist = { ...dupe.enabledByPlaylist }
        for (const pid of added)
          newEnabledByPlaylist[pid] = true
        await db.tracks.update(dupe.id, {
          playlistIds: [
            ...dupe.playlistIds,
            ...added,
          ],
          enabledByPlaylist: newEnabledByPlaylist,
        })
        dupe.playlistIds = [
          ...dupe.playlistIds,
          ...added,
        ]
        dupe.enabledByPlaylist = newEnabledByPlaylist
      }
      else {
        const id = crypto.randomUUID()
        const full = { ...track, id, createdAt: now }
        await db.tracks.add(full)
        if (track.audioUrl)
          byAudioUrl.set(track.audioUrl, full as Track)
      }
    }
  })
}

export async function updateTrack(id: string, data: Partial<Omit<Track, 'id' | 'createdAt'>>): Promise<void> {
  await db.tracks.update(id, data)
}

export async function setTrackEnabledForPlaylist(id: string, playlistId: string, enabled: boolean): Promise<void> {
  const track = await db.tracks.get(id)
  if (!track)
    return
  await db.tracks.update(id, {
    enabledByPlaylist: { ...track.enabledByPlaylist, [playlistId]: enabled },
  })
}

export async function deleteTrack(id: string): Promise<void> {
  await db.tracks.delete(id)
}

export async function getTracksByPlaylist(playlistId: string): Promise<Track[]> {
  return db.tracks.where('playlistIds').equals(playlistId).toArray()
}

export async function getTracksByTag(tag: string): Promise<Track[]> {
  return db.tracks.where('tags').equals(tag).toArray()
}

export interface CSVApplyResult {
  updated: number
  notFound: string[]
  previewUrls: string[]
}

export async function applyCSVToPlaylist(
  playlistId: string,
  rows: TrackAnnotation[],
): Promise<CSVApplyResult> {
  const tracks = await db.tracks.where('playlistIds').equals(playlistId).toArray()
  const bySourceId = new Map(tracks.map(t => [t.sourceId, t]))
  const byLocalId = new Map(tracks.map((t) => {
    const slash = t.sourceId.lastIndexOf('/')
    return [
      slash >= 0
        ? t.sourceId.slice(slash + 1)
        : t.sourceId,
      t,
    ]
  }))

  const notFound: string[] = []
  const previewUrlSet = new Set<string>()
  let updated = 0

  for (const row of rows) {
    const track = bySourceId.get(row.sourceId) ?? byLocalId.get(row.sourceId)
    if (!track) {
      notFound.push(row.sourceId)
      continue
    }
    const updateData: Partial<Track> = { tags: row.tags, playbackRange: row.playbackRange }
    if (row.enabled !== undefined)
      updateData.enabledByPlaylist = { ...track.enabledByPlaylist, [playlistId]: row.enabled }
    if (row.previewImageUrl !== undefined) {
      updateData.previewImageUrl = row.previewImageUrl
      previewUrlSet.add(row.previewImageUrl)
    }
    await db.tracks.update(track.id, updateData)
    updated++
  }

  return {
    updated,
    notFound,
    previewUrls: [...previewUrlSet],
  }
}

export async function getAllTags(): Promise<string[]> {
  const tracks = await db.tracks.toArray()
  const tags = new Set<string>()
  for (const track of tracks) {
    for (const tag of track.tags)
      tags.add(tag)
  }
  return [...tags].sort()
}

// Categories

export async function addCategory(data: NewCategory): Promise<string> {
  const id = crypto.randomUUID()
  await db.categories.add({
    ...data,
    id,
    createdAt: Date.now(),
  })
  return id
}

export async function updateCategory(
  id: string,
  data: Partial<Omit<Category, 'id' | 'createdAt'>>,
): Promise<void> {
  await db.categories.update(id, data)
}

export async function deleteCategory(id: string): Promise<void> {
  await db.transaction('rw', db.categories, db.categorySetMembers, async () => {
    await db.categories.delete(id)
    const members = await db.categorySetMembers.where('categoryId').equals(id).toArray()
    await db.categorySetMembers.bulkDelete(members.map(m => m.id))
  })
}

export async function getAllCategories(): Promise<Category[]> {
  return db.categories.toArray()
}

/**
 * Upsert keyed by `displayName` (unique in the database): the file is the source of truth and the
 * library its working copy, so a category already stored under that name is overwritten with what
 * the file says. Every writable field is passed explicitly — `undefined` deletes the key in Dexie,
 * which is what makes a file that dropped `description` actually clear it instead of keeping the
 * old value (`multiplier` falls back to its default instead, since a category always has one). A
 * name repeated inside one file is a parse error, caught before this point.
 */
export async function importCategories(
  rows: ParsedCategory[],
): Promise<{ created: number, updated: number }> {
  let created = 0
  let updated = 0

  await db.transaction('rw', db.categories, async () => {
    const byName = new Map((await db.categories.toArray()).map(c => [c.displayName, c]))

    for (const row of rows) {
      const existing = byName.get(row.displayName)

      if (existing) {
        await db.categories.update(existing.id, {
          match: row.match,
          description: row.description,
          // Not `row.multiplier`: `undefined` would delete the key, and a stored category always
          // has a multiplier — a file that drops it resets it to the default instead.
          multiplier: row.multiplier ?? 1,
        })
        updated++
        continue
      }

      await db.categories.add({
        ...row,
        multiplier: row.multiplier ?? 1,
        id: crypto.randomUUID(),
        createdAt: Date.now(),
      })
      created++
    }
  })

  return { created, updated }
}

// Category Sets

/** Name a set gets for its only dimension until the user adds or renames dimensions. */
const DEFAULT_DIMENSION_NAME = 'Categories'
const DEFAULT_BASE_POINTS = 10

type DimensionSettings = Pick<CategoryDimension, 'optional' | 'skipMultiplier'>

/** A dimension is mandatory until the user makes it optional, and then scores ×1 when skipped. */
function newDimension(
  name: string = DEFAULT_DIMENSION_NAME,
  settings: DimensionSettings = { optional: false, skipMultiplier: 1 },
): CategoryDimension {
  return {
    id: crypto.randomUUID(),
    name,
    ...settings,
  }
}

export async function addCategorySet(name: string): Promise<string> {
  const id = crypto.randomUUID()
  await db.categorySets.add({
    id,
    name,
    dimensions: [
      newDimension(),
    ],
    basePoints: DEFAULT_BASE_POINTS,
    valueLimitations: [],
    minDistances: [],
    createdAt: Date.now(),
  })
  return id
}

/**
 * `dimensions` is deliberately not writable here: removing a dimension must take its members with
 * it, so dimensions only change through `addDimension` / `updateDimension` / `removeDimension`.
 */
export async function updateCategorySet(id: string, data: Partial<Omit<CategorySet, 'id' | 'createdAt' | 'dimensions'>>): Promise<void> {
  if (data.basePoints !== undefined && !(Number.isFinite(data.basePoints) && data.basePoints > 0))
    throw new Error(`Base points must be a positive number, got ${data.basePoints}`)

  await db.categorySets.update(id, data)
}

async function getSetOrThrow(setId: string): Promise<CategorySet> {
  const set = await db.categorySets.get(setId)
  if (!set)
    throw new Error(`Category set ${setId} does not exist`)
  return set
}

/** A dimension's name is its label in the picker, so two dimensions of one set may not share it. */
function validDimensionName(set: CategorySet, name: string, exceptDimensionId?: string): string {
  const trimmed = name.trim()
  if (!trimmed)
    throw new Error('Dimension name is required')
  if (set.dimensions.some(d => d.name === trimmed && d.id !== exceptDimensionId))
    throw new Error(`Dimension "${trimmed}" already exists in set "${set.name}"`)
  return trimmed
}

export async function addDimension(setId: string, name: string): Promise<string> {
  return db.transaction('rw', db.categorySets, async () => {
    const set = await getSetOrThrow(setId)
    const dimension = newDimension(validDimensionName(set, name))
    await db.categorySets.update(setId, {
      dimensions: [...set.dimensions, dimension],
    })
    return dimension.id
  })
}

export type DimensionPatch = Partial<Pick<CategoryDimension, 'name' | 'optional' | 'skipMultiplier'>>

export async function updateDimension(setId: string, dimensionId: string, patch: DimensionPatch): Promise<void> {
  if (patch.skipMultiplier !== undefined && !(Number.isFinite(patch.skipMultiplier) && patch.skipMultiplier > 0))
    throw new Error(`Random multiplier must be a positive number, got ${patch.skipMultiplier}`)

  await db.transaction('rw', db.categorySets, async () => {
    const set = await getSetOrThrow(setId)
    if (!set.dimensions.some(d => d.id === dimensionId))
      throw new Error(`Dimension ${dimensionId} does not exist in set "${set.name}"`)
    // Field by field rather than a spread: a key present with `undefined` must not erase a value.
    await db.categorySets.update(setId, {
      dimensions: set.dimensions.map((d) => {
        if (d.id !== dimensionId)
          return d
        const updated = { ...d }
        if (patch.name !== undefined)
          updated.name = validDimensionName(set, patch.name, dimensionId)
        if (patch.optional !== undefined)
          updated.optional = patch.optional
        if (patch.skipMultiplier !== undefined)
          updated.skipMultiplier = patch.skipMultiplier
        return updated
      }),
    })
  })
}

/** Takes the dimension's members with it. The last dimension cannot go — a set always has one. */
export async function removeDimension(setId: string, dimensionId: string): Promise<void> {
  await db.transaction('rw', db.categorySets, db.categorySetMembers, async () => {
    const set = await getSetOrThrow(setId)
    if (!set.dimensions.some(d => d.id === dimensionId))
      throw new Error(`Dimension ${dimensionId} does not exist in set "${set.name}"`)
    if (set.dimensions.length === 1)
      throw new Error(`Cannot remove the last dimension of set "${set.name}"`)

    await db.categorySets.update(setId, {
      dimensions: set.dimensions.filter(d => d.id !== dimensionId),
    })
    const members = await db.categorySetMembers.where('categorySetId').equals(setId).toArray()
    await db.categorySetMembers.bulkDelete(members.filter(m => m.dimensionId === dimensionId).map(m => m.id))
  })
}

/**
 * Sorts by `name` before writing so the exported JSON is stable across saves. Rejects a duplicate
 * `name` with an error — the UI is expected to catch this earlier, but this is the last line of
 * defense before the array is trusted as one entry per field.
 */
export async function setCategorySetValueLimitations(setId: string, limitations: FieldLimitation[]): Promise<void> {
  const duplicateName = findDuplicateLimitationName(limitations)
  if (duplicateName)
    throw new Error(`Duplicate value limitation "${duplicateName}"`)

  const duplicatePair = findLimitationWithDuplicatePair(limitations)
  if (duplicatePair)
    throw new Error(`Duplicate pair limit "${duplicatePair.duplicate}" in value limitation "${duplicatePair.limitation.name}"`)

  const sorted = [...limitations].sort((a, b) => a.name.localeCompare(b.name))
  await db.categorySets.update(setId, { valueLimitations: sorted })
}

/**
 * Same contract as `setCategorySetValueLimitations`: sorted by `name` so the exported JSON is
 * stable across saves, and a repeated `name` is rejected rather than merged — the engine reads the
 * array as one entry per field (see `src/lib/minDistance.ts`).
 */
export async function setCategorySetMinDistances(setId: string, distances: FieldMinDistance[]): Promise<void> {
  const duplicateName = findDuplicateMinDistanceName(distances)
  if (duplicateName)
    throw new Error(`Duplicate minimum distance "${duplicateName}"`)

  const sorted = [...distances].sort((a, b) => a.name.localeCompare(b.name))
  await db.categorySets.update(setId, { minDistances: sorted })
}

export async function deleteCategorySet(id: string): Promise<void> {
  await db.transaction('rw', db.categorySets, db.categorySetMembers, db.playlists, async () => {
    await db.categorySets.delete(id)
    const members = await db.categorySetMembers.where('categorySetId').equals(id).toArray()
    await db.categorySetMembers.bulkDelete(members.map(m => m.id))
    const playlists = await db.playlists.where('categorySetId').equals(id).toArray()
    for (const p of playlists)
      await db.playlists.update(p.id, { categorySetId: undefined })
  })
}

export async function getAllCategorySets(): Promise<CategorySet[]> {
  return db.categorySets.orderBy('name').toArray()
}

// Category Set Members

/**
 * A category is a member of a set at most once, so adding one that already sits in any dimension
 * of the set is a no-op — the same as adding it twice to one dimension.
 */
export async function addCategoryToSet(setId: string, dimensionId: string, categoryId: string): Promise<void> {
  await db.transaction('rw', db.categorySets, db.categorySetMembers, async () => {
    const set = await getSetOrThrow(setId)
    if (!set.dimensions.some(d => d.id === dimensionId))
      throw new Error(`Dimension ${dimensionId} does not exist in set "${set.name}"`)

    const existing = await db.categorySetMembers.where('categorySetId').equals(setId).toArray()
    const alreadyMember = existing.some(m => m.categoryId === categoryId)
    if (alreadyMember)
      return
    const maxOrder = existing
      .filter(m => m.dimensionId === dimensionId)
      .reduce((acc, m) => Math.max(acc, m.order), -1)
    await db.categorySetMembers.add({
      id: crypto.randomUUID(),
      categorySetId: setId,
      dimensionId,
      categoryId,
      order: maxOrder + 1,
    })
  })
}

export async function removeCategoryFromSet(setId: string, categoryId: string): Promise<void> {
  const member = await db.categorySetMembers
    .where('categorySetId')
    .equals(setId)
    .filter(m => m.categoryId === categoryId)
    .first()
  if (member)
    await db.categorySetMembers.delete(member.id)
}

/** Moves within the member's own dimension only — order is counted per dimension. */
export async function moveCategoryInSet(setId: string, categoryId: string, direction: 'up' | 'down'): Promise<void> {
  await db.transaction('rw', db.categorySetMembers, async () => {
    const setMembers = await db.categorySetMembers.where('categorySetId').equals(setId).toArray()
    const moved = setMembers.find(m => m.categoryId === categoryId)
    if (!moved)
      return
    const members = setMembers
      .filter(m => m.dimensionId === moved.dimensionId)
      .sort((a, b) => a.order - b.order)
    const index = members.indexOf(moved)
    const swapIndex = direction === 'up'
      ? index - 1
      : index + 1
    if (swapIndex < 0 || swapIndex >= members.length)
      return
    const current = members[index]
    const neighbor = members[swapIndex]
    await db.categorySetMembers.update(current.id, { order: neighbor.order })
    await db.categorySetMembers.update(neighbor.id, { order: current.order })
  })
}

/** Grouped by dimension (in the set's dimension order), then by `order` within each dimension. */
export async function getMembersForSet(setId: string): Promise<CategorySetMember[]> {
  const [set, members] = await Promise.all([
    db.categorySets.get(setId),
    db.categorySetMembers.where('categorySetId').equals(setId).toArray(),
  ])
  return sortMembersByDimension(members, set?.dimensions ?? [])
}

export function sortMembersByDimension(members: CategorySetMember[], dimensions: CategoryDimension[]): CategorySetMember[] {
  const dimensionIndex = new Map(dimensions.map((d, index) => [d.id, index]))
  return [...members].sort((a, b) =>
    (dimensionIndex.get(a.dimensionId) ?? dimensions.length) - (dimensionIndex.get(b.dimensionId) ?? dimensions.length)
    || a.order - b.order)
}

export async function getCategoriesForSet(setId: string): Promise<Category[]> {
  const members = await getMembersForSet(setId)
  const categories = await db.categories.bulkGet(members.map(m => m.categoryId))
  const result: Category[] = []
  for (let i = 0; i < members.length; i++) {
    const cat = categories[i]
    if (cat)
      result.push(cat)
  }
  return result
}

export async function getCategoriesForPlaylists(playlistIds: string[]): Promise<Category[]> {
  if (playlistIds.length === 0)
    return []

  const playlists = await db.playlists.bulkGet(playlistIds)
  const setIds = [
    ...new Set(
      playlists.flatMap(p => p?.categorySetId
        ? [p.categorySetId]
        : []),
    ),
  ]

  if (setIds.length === 0)
    return []

  const seenCategoryIds = new Set<string>()
  const result: Category[] = []

  for (const setId of setIds) {
    const members = await getMembersForSet(setId)
    const categories = await db.categories.bulkGet(members.map(m => m.categoryId))
    for (let i = 0; i < members.length; i++) {
      const cat = categories[i]
      if (cat && !seenCategoryIds.has(cat.id)) {
        seenCategoryIds.add(cat.id)
        result.push(cat)
      }
    }
  }

  return result
}

// Category Set exchange

/**
 * Categories are addressed by `displayName`, so a set file only means something next to the
 * category file it was exported with.
 *
 * A set whose every name resolves is written exactly as the file has it — membership replaced,
 * dimensions and their order taken from the file, which is what makes reordering the file show up in
 * the UI.
 * A set with an unresolvable name is only ever built up, never rebuilt: a new set gets the members
 * that do resolve, an existing one is left exactly as it was and reported in `unchangedSets`.
 * Rebuilding it would silently empty the user's set when the sets file is imported before the
 * categories file.
 */
export async function importCategorySets(
  rows: ParsedCategorySet[],
): Promise<{ created: number, updated: number, unchangedSets: string[], unknownCategories: string[] }> {
  let created = 0
  let updated = 0
  const unchangedSets: string[] = []
  const unknownCategories: string[] = []

  await db.transaction('rw', db.categorySets, db.categorySetMembers, db.categories, async () => {
    const categoryByName = new Map((await db.categories.toArray()).map(c => [c.displayName, c]))
    const setByName = new Map((await db.categorySets.toArray()).map(s => [s.name, s]))

    for (const row of rows) {
      const unknown = row.dimensions
        .flatMap(dimension => dimension.categories)
        .filter(name => !categoryByName.has(name))
      unknownCategories.push(...unknown)

      const existingSet = setByName.get(row.name)

      if (existingSet && unknown.length > 0) {
        unchangedSets.push(row.name)
        continue
      }

      // A dimension the set already has under the same name keeps its id, so a reimport of an
      // unchanged file does not churn ids; every other dimension is new. Either way the file decides
      // whether the dimension is optional and what skipping it is worth.
      const existingDimensionByName = new Map((existingSet?.dimensions ?? []).map(d => [d.name, d]))
      const dimensions = row.dimensions.map((dimension) => {
        const settings = { optional: dimension.optional, skipMultiplier: dimension.skipMultiplier }
        const existing = existingDimensionByName.get(dimension.name)
        return existing
          ? {
              ...existing,
              ...settings,
            }
          : newDimension(dimension.name, settings)
      })

      let setId: string

      if (existingSet) {
        setId = existingSet.id
        const members = await db.categorySetMembers.where('categorySetId').equals(setId).toArray()
        await db.categorySetMembers.bulkDelete(members.map(m => m.id))
        // Every column of the set the file carries is replaced by what the file says: leaving one
        // behind would reimport a set as a mix of the file's rules and the old ones.
        await db.categorySets.update(setId, {
          dimensions,
          basePoints: row.basePoints,
          valueLimitations: row.valueLimitations,
          minDistances: row.minDistances,
        })
        updated++
      }
      else {
        setId = crypto.randomUUID()
        await db.categorySets.add({
          id: setId,
          name: row.name,
          dimensions,
          basePoints: row.basePoints,
          valueLimitations: row.valueLimitations,
          minDistances: row.minDistances,
          createdAt: Date.now(),
        })
        created++
      }

      // The parser already rejected a category named in two dimensions, so `added` only catches a
      // repeat within one dimension — which keeps its first position.
      const added = new Set<string>()

      for (const [dimensionIndex, dimension] of row.dimensions.entries()) {
        let order = 0
        for (const categoryName of dimension.categories) {
          const category = categoryByName.get(categoryName)
          if (!category || added.has(category.id))
            continue

          added.add(category.id)
          await db.categorySetMembers.add({
            id: crypto.randomUUID(),
            categorySetId: setId,
            dimensionId: dimensions[dimensionIndex].id,
            categoryId: category.id,
            order: order++,
          })
        }
      }
    }
  })

  return {
    created,
    updated,
    unchangedSets,
    unknownCategories,
  }
}

export async function exportCategorySet(setId: string): Promise<CategorySetExportMember[]> {
  const members = await getMembersForSet(setId)
  const categories = await db.categories.bulkGet(members.map(m => m.categoryId))
  const result: CategorySetExportMember[] = []
  for (let i = 0; i < members.length; i++) {
    const cat = categories[i]
    if (cat)
      result.push({ category: cat, dimensionId: members[i].dimensionId, order: members[i].order })
  }
  return result
}

export async function exportAllCategorySets(): Promise<Array<{ set: CategorySet, members: CategorySetExportMember[] }>> {
  const sets = await getAllCategorySets()
  const result = []
  for (const set of sets) {
    const members = await exportCategorySet(set.id)
    result.push({ set, members })
  }
  return result
}
