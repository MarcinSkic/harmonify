import type { GameResultRepository } from '../types'
import { db } from '@/db'

export const dexieGameResultRepository: GameResultRepository = {
  async getAll() {
    return db.gameResults.orderBy('finishedAt').reverse().toArray()
  },

  async get(id) {
    return db.gameResults.get(id)
  },

  async save(result) {
    await db.gameResults.put(result)
  },

  async saveAll(results) {
    await db.transaction('rw', db.gameResults, () => db.gameResults.bulkPut(results))
  },

  async delete(id) {
    await db.gameResults.delete(id)
  },

  async each(visit) {
    await db.gameResults.each(result => visit(result))
  },
}
