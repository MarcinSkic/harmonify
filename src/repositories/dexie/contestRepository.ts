import type { ContestRepository } from '../types'
import { db } from '@/db'
import { toLiveQuery } from './liveQuery'

function getAll() {
  return db.contests.orderBy('name').toArray()
}

export const dexieContestRepository: ContestRepository = {
  async get(id) {
    return db.contests.get(id)
  },

  async getAll() {
    return getAll()
  },

  async change(plan) {
    await db.transaction('rw', db.contests, async () => {
      // One by one rather than `bulkPut`, which wraps the error of a failed write in one of its own.
      for (const contest of plan(await db.contests.toArray()))
        await db.contests.put(contest)
    })
  },

  async delete(id) {
    await db.contests.delete(id)
  },

  observe(id) {
    return toLiveQuery(() => db.contests.get(id))
  },

  observeAll() {
    return toLiveQuery(getAll)
  },
}
