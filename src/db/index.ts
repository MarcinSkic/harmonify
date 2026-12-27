import type { EntityTable } from 'dexie'
import type { Contest, GameResult, LinkPreview, LocalGame, OverlayField, TrackOverlay } from './schemas'
import Dexie from 'dexie'

export const db = new Dexie('harmonify') as Dexie & {
  trackOverlays: EntityTable<TrackOverlay, 'id'>
  overlayFields: EntityTable<OverlayField, 'name'>
  contests: EntityTable<Contest, 'id'>
  localGames: EntityTable<LocalGame, 'id'>
  gameResults: EntityTable<GameResult, 'id'>
  linkPreviews: EntityTable<LinkPreview, 'url'>
}

db.version(1).stores({
  trackOverlays: 'id',
  overlayFields: 'name',
  categorySets: 'id, name',
  localGames: 'id, status',
  gameResults: 'id, finishedAt',
  linkPreviews: 'url, status',
})

// `categorySets` became `contests`. Its rows are dropped on purpose, not carried over: contests are
// imported again from their files.
db.version(2).stores({
  categorySets: null,
  contests: 'id, name',
})
