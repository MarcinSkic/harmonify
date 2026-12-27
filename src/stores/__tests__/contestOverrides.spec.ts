import type { Contest, ContestSettingsOverrides } from '@/db/schemas'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { LOCAL_STORAGE } from '@/consts'
import { db } from '@/db'
import { ContestService } from '@/services'
import { useContestOverridesStore, useContestsStore } from '@/stores'

function makeContest(settings?: ContestSettingsOverrides): Contest {
  return {
    id: crypto.randomUUID(),
    name: 'Konkurs',
    dimensions: [],
    basePoints: 10,
    valueLimitations: [],
    minDistances: [],
    settings,
    createdAt: 1,
  }
}

/** A store as the next visit creates it, reading what this browser holds. */
function openStore() {
  setActivePinia(createPinia())
  return useContestOverridesStore()
}

beforeEach(async () => {
  localStorage.clear()
  await db.contests.clear()
})

describe('contestOverrides', () => {
  it('remembers the changes to each contest apart, also for the next visit', async () => {
    const [first, second] = [
      makeContest({ trackDuration: 15 }),
      makeContest(),
    ]
    const store = openStore()
    store.change(first, { trackDuration: 12 })
    store.change(first, { maxRounds: 5 })
    store.change(second, { trackDuration: 7 })
    await nextTick()

    const reopened = openStore()
    expect(reopened.changesOf(first)).toEqual({ trackDuration: 12, maxRounds: 5 })
    expect(reopened.changesOf(second)).toEqual({ trackDuration: 7 })
  })

  it('forgets a setting put back to the value of the contest, and the entry with the last one', () => {
    const contest = makeContest({
      trackDuration: 15,
      randomStartRange: [0, 50],
    })
    const store = openStore()
    // The app's default, but not the contest's.
    store.change(contest, {
      trackDuration: 20,
      randomStartRange: [0, 60],
    })
    expect(store.changesOf(contest)).toEqual({
      trackDuration: 20,
      randomStartRange: [0, 60],
    })

    store.change(contest, {
      randomStartRange: [0, 50],
    })
    expect(store.overrides).toEqual({
      [contest.id]: { trackDuration: 20 },
    })
    store.change(contest, { trackDuration: 15 })
    expect(store.overrides).toEqual({})
  })

  it('does not count a change the contest has caught up with', () => {
    const contest = makeContest()
    const store = openStore()
    store.change(contest, { trackDuration: 12, partialPoints: 5 })

    expect(store.changesOf({
      ...contest,
      settings: { trackDuration: 12 },
    })).toEqual({ partialPoints: 5 })
    // Only passed through on the way to another value.
    expect(store.changesOf({
      ...contest,
      settings: { trackDuration: 11 },
    })).toEqual({ trackDuration: 12, partialPoints: 5 })
  })

  it('resets one contest only', () => {
    const [first, second] = [
      makeContest(),
      makeContest(),
    ]
    const store = openStore()
    store.change(first, { trackDuration: 12 })
    store.change(second, { trackDuration: 7 })

    store.reset(first.id)

    expect(store.changesOf(first)).toEqual({})
    expect(store.changesOf(second)).toEqual({ trackDuration: 7 })
  })

  it('leaves out broken entries and keeps the valid ones', () => {
    const contest = makeContest()
    localStorage.setItem(LOCAL_STORAGE.CONTEST_OVERRIDES, JSON.stringify({
      'out-of-range': { trackDuration: 99 },
      'unknown-key': { saveGame: false },
      'not-an-object': 5,
      [contest.id]: { trackDuration: 12 },
    }))
    expect(openStore().overrides).toEqual({
      [contest.id]: { trackDuration: 12 },
    })
  })

  it.each(['{broken', 'null', '[1]', '"text"'])('starts empty from %s and still saves', async (raw) => {
    localStorage.setItem(LOCAL_STORAGE.CONTEST_OVERRIDES, raw)
    const contest = makeContest()
    const store = openStore()
    expect(store.overrides).toEqual({})

    store.change(contest, { trackDuration: 12 })
    await nextTick()
    expect(openStore().changesOf(contest)).toEqual({ trackDuration: 12 })
  })

  it('goes away with a deleted contest, unless the deletion fails', async () => {
    const id = await ContestService.addContest('Konkurs')
    const contest = (await ContestService.getContest(id))!
    const store = openStore()
    store.change(contest, { trackDuration: 12 })

    const deleting = db.contests.hook('deleting')
    const fail = () => {
      throw new Error('Disk full')
    }
    deleting.subscribe(fail)
    await expect(useContestsStore().remove(id)).rejects.toThrow()
    deleting.unsubscribe(fail)
    expect(store.changesOf(contest)).toEqual({ trackDuration: 12 })

    await useContestsStore().remove(id)
    expect(store.overrides).toEqual({})
  })
})
