import type { TrackOverlayRepository } from '../types'
import { db } from '@/db'

export const dexieTrackOverlayRepository: TrackOverlayRepository = {
  async get(key) {
    return db.trackOverlays.get(key)
  },

  async getMany(keys) {
    const overlays = await db.trackOverlays.bulkGet(keys)
    return overlays.filter(overlay => overlay !== undefined)
  },

  async getAll() {
    return db.trackOverlays.toArray()
  },

  async change(key, plan) {
    await db.transaction('rw', db.trackOverlays, async () => {
      const changed = plan(await db.trackOverlays.get(key))
      if (changed)
        await db.trackOverlays.put(changed)
    })
  },

  async move(moves) {
    await db.transaction('rw', db.trackOverlays, async () => {
      await db.trackOverlays.bulkPut(moves.map(m => m.row))
      await db.trackOverlays.bulkDelete(moves.map(m => m.from))
    })
  },

  async each(visit) {
    await db.trackOverlays.each(overlay => visit(overlay))
  },
}
