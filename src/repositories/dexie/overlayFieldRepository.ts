import type { OverlayFieldRepository } from '../types'
import { db } from '@/db'
import { toLiveQuery } from './liveQuery'

function getAll() {
  return db.overlayFields.orderBy('name').toArray()
}

export const dexieOverlayFieldRepository: OverlayFieldRepository = {
  async get(name) {
    return db.overlayFields.get(name)
  },

  async getAll() {
    return getAll()
  },

  async save(field) {
    await db.overlayFields.put(field)
  },

  async delete(name) {
    await db.overlayFields.delete(name)
  },

  observeAll() {
    return toLiveQuery(getAll)
  },
}
