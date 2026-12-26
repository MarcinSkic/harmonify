import type { EntityTable } from 'dexie'
import type { CategorySet, GameResult, LinkPreview, LocalGame, OverlayField, TrackOverlay } from './schemas'
import Dexie from 'dexie'

export const db = new Dexie('harmonify') as Dexie & {
  trackOverlays: EntityTable<TrackOverlay, 'id'>
  overlayFields: EntityTable<OverlayField, 'name'>
  categorySets: EntityTable<CategorySet, 'id'>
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
