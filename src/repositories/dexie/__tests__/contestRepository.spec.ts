import type { Contest } from '@/db/schemas'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db'
import { describeContestRepository } from '../../__tests__/contracts/contestRepository'
import { dexieContestRepository } from '../contestRepository'

describeContestRepository('Dexie', dexieContestRepository)

describe('a write that fails halfway', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should take back the writes before it and pass the error on as it is', async () => {
    await db.contests.clear()
    const error = new Error('Disk full')
    const put = db.contests.put.bind(db.contests)
    vi.spyOn(db.contests, 'put')
      .mockImplementationOnce(contest => put(contest))
      .mockRejectedValueOnce(error)

    await expect(dexieContestRepository.change(() => [
      { id: 'a', name: 'A' } as Contest,
      { id: 'b', name: 'B' } as Contest,
    ])).rejects.toBe(error)

    expect(await db.contests.count()).toBe(0)
  })
})
