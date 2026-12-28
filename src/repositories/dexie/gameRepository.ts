import type { GameRepository } from '../types'
import { db } from '@/db'

export const dexieGameRepository: GameRepository = {
  async get(id) {
    return db.localGames.get(id)
  },

  async save(game) {
    await db.localGames.put(game)
  },

  async delete(id) {
    await db.localGames.delete(id)
  },

  async getUnfinished() {
    const games = await db.localGames
      .where('status')
      .equals('playing')
      .sortBy('createdAt')
    return games.reverse()
  },

  async each(visit) {
    await db.localGames.each(game => visit(game))
  },
}
