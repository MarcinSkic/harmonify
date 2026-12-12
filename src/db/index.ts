import type { EntityTable } from 'dexie'
import type { Category, CategorySet, CategorySetMember, GameResult, LinkPreview, LocalGame, OverlayField, Playlist, Track, TrackOverlay } from './schemas'
import Dexie from 'dexie'

export const db = new Dexie('harmonifyLibrary') as Dexie & {
  playlists: EntityTable<Playlist, 'id'>
  tracks: EntityTable<Track, 'id'>
  localGames: EntityTable<LocalGame, 'id'>
  categories: EntityTable<Category, 'id'>
  linkPreviews: EntityTable<LinkPreview, 'url'>
  gameResults: EntityTable<GameResult, 'id'>
  categorySets: EntityTable<CategorySet, 'id'>
  categorySetMembers: EntityTable<CategorySetMember, 'id'>
  trackOverlays: EntityTable<TrackOverlay, 'id'>
  overlayFields: EntityTable<OverlayField, 'name'>
}

db.version(1).stores({
  playlists: 'id, name, source, createdAt',
  tracks: 'id, sourceId, name, *playlistIds, *tags, metadataSource, createdAt, enabled',
  localGames: 'id, status, createdAt',
  categories: 'id, order, enabled, *tagFilter',
  linkPreviews: 'url, status, nextRetryAt',
})

db.version(2)
  .stores({
    categories: 'id, &displayName, order, enabled, *tagFilter',
  })
  .upgrade(async (tx) => {
    const all = await tx.table('categories').toArray()
    const byName = new Map<string, typeof all>()
    for (const cat of all) {
      if (!byName.has(cat.displayName))
        byName.set(cat.displayName, [])
      byName.get(cat.displayName)!.push(cat)
    }
    const toDelete: string[] = []
    for (const [, group] of byName) {
      if (group.length <= 1)
        continue
      group.sort((a: { order: number, createdAt: number }, b: { order: number, createdAt: number }) =>
        a.order - b.order || a.createdAt - b.createdAt)
      toDelete.push(...group.slice(1).map((c: { id: string }) => c.id))
    }
    if (toDelete.length > 0)
      await tx.table('categories').bulkDelete(toDelete)
  })

db.version(3).stores({
  gameResults: 'id, finishedAt',
})

db.version(4)
  .stores({
    categorySets: 'id, name, createdAt',
    categorySetMembers: 'id, categorySetId, categoryId',
    categories: 'id, &displayName, *tagFilter',
    playlists: 'id, name, source, categorySetId, createdAt',
  })
  .upgrade(async (tx) => {
    const cats = await tx.table('categories').toArray()
    for (const cat of cats) {
      const { enabled: _e, order: _o, ...rest } = cat
      await tx.table('categories').put(rest)
    }
  })

db.version(5)
  .stores({
    tracks: 'id, sourceId, name, *playlistIds, *tags, metadataSource, createdAt',
  })
  .upgrade(async (tx) => {
    await tx.table('tracks').toCollection().modify((track) => {
      const enabledByPlaylist: Record<string, boolean> = {}
      for (const pid of track.playlistIds ?? [])
        enabledByPlaylist[pid] = track.enabled !== false
      track.enabledByPlaylist = enabledByPlaylist
      delete track.enabled
    })
  })

db.version(6).stores({
  trackOverlays: 'id',
})

db.version(7)
  .stores({
    categories: 'id, &displayName', // *tagFilter dropped — the field itself is gone
    overlayFields: 'name',
  })
  .upgrade(async (tx) => {
    // Clean start: `tagFilter` held tags of the old Harmonify library, not Navidrome field names,
    // so there is nothing to derive a `<field> <operator> <value>` predicate from. Category rows go,
    // and with them the set members pointing at them — named sets survive, empty.
    // Games are deliberately left alone: an unfinished category game from before the migration stops
    // resolving its categories, which is a changelog entry, not a reason for a destructive migration.
    const categoryIds = (await tx.table('categories').toArray()).map((c: { id: string }) => c.id)
    if (categoryIds.length === 0)
      return

    const orphanedMembers = await tx.table('categorySetMembers').where('categoryId').anyOf(categoryIds).toArray()
    await tx.table('categorySetMembers').bulkDelete(orphanedMembers.map((m: { id: string }) => m.id))
    await tx.table('categories').bulkDelete(categoryIds)
  })

db.version(8).upgrade(async (tx) => {
  // Category dimensions: a category's absolute `points` becomes a `multiplier` of the set's
  // `basePoints`, and every existing set becomes a one-dimension set worth 10 base points — so a
  // migrated set scores exactly what it scored before (10 × points / 10). A category without
  // points (or with a non-positive value, which a multiplier cannot express) scores ×1.
  await tx.table('categories').toCollection().modify((category) => {
    category.multiplier = typeof category.points === 'number' && category.points > 0
      ? category.points / 10
      : 1
    delete category.points
  })

  const dimensionBySet = new Map<string, string>()
  await tx.table('categorySets').toCollection().modify((set) => {
    const dimensionId = crypto.randomUUID()
    dimensionBySet.set(set.id, dimensionId)
    set.dimensions = [
      { id: dimensionId, name: 'Categories' },
    ]
    set.basePoints = 10
  })

  // A member whose set is gone would be left without a `dimensionId` — it is unreachable anyway
  // (`deleteCategorySet` removes members with their set), so it goes rather than break the shape.
  const orphanedMemberIds: string[] = []
  await tx.table('categorySetMembers').toCollection().modify((member) => {
    const dimensionId = dimensionBySet.get(member.categorySetId)
    if (dimensionId)
      member.dimensionId = dimensionId
    else
      orphanedMemberIds.push(member.id)
  })
  if (orphanedMemberIds.length > 0)
    await tx.table('categorySetMembers').bulkDelete(orphanedMemberIds)

  // An unfinished game froze a single `currentCategory` and flat per-category limits, neither of
  // which the dimension model can resume. Finished games are never resumed, so they stay, and
  // `gameResults` are not touched: each round carries its own `categoryName` / `categoryPoints`.
  await tx.table('localGames').toCollection().filter(game => game.status !== 'finished').delete()
})

db.version(9).upgrade(async (tx) => {
  // Optional dimensions: every existing dimension stays mandatory and scores ×1 when skipped. Dexie
  // never runs the Zod defaults on read, so without this the engine would see `undefined`. Only
  // missing values are filled, so a row already in the new shape is left as it is.
  function fillDimension(dimension: { optional?: boolean, skipMultiplier?: number }) {
    dimension.optional ??= false
    dimension.skipMultiplier ??= 1
  }

  await tx.table('categorySets').toCollection().modify((set) => {
    for (const dimension of set.dimensions ?? [])
      fillDimension(dimension)
  })

  // Finished games are never resumed, so only the unfinished ones need the frozen copy filled in.
  // A random game froze no dimensions, but every unfinished game gets the empty skip list.
  await tx.table('localGames').toCollection().filter(game => game.status !== 'finished').modify((game) => {
    for (const dimension of game.dimensions ?? [])
      fillDimension(dimension)
    game.currentSkippedDimensionIds ??= []
  })
})
