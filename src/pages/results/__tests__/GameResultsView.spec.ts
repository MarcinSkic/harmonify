import type { VueWrapper } from '@vue/test-utils'
import type { GameResult } from '@/db/schemas'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db'
import GameResultsView from '../GameResultsView.vue'

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
}))
vi.mock('vue-sonner', async importOriginal => ({
  ...await importOriginal<typeof import('vue-sonner')>(),
  toast,
}))
vi.mock('vue-router', async importOriginal => ({
  ...await importOriginal<typeof import('vue-router')>(),
  useRouter: () => ({
    push: vi.fn(),
  }),
}))

let wrapper: VueWrapper | null = null

function makeResult(finishedAt: number): GameResult {
  return {
    id: crypto.randomUUID(),
    createdAt: 1,
    finishedAt,
    gameMode: 'random',
    teams: [
      { id: 'red', name: 'Red', totalScore: 10 },
    ],
    rounds: [],
    selectedPlaylists: [],
  }
}

/** Resolves once the import has ended, whichever toast it ended with. */
async function importText(text: string) {
  wrapper = mount(GameResultsView)
  const input = wrapper.find('input[type="file"]')
  Object.defineProperty(input.element, 'files', {
    value: [
      new File([text], 'results.json', { type: 'application/json' }),
    ],
    configurable: true,
  })
  await input.trigger('change')
  await vi.waitFor(
    () => expect(toast.success.mock.calls.length + toast.error.mock.calls.length).toBe(1),
    { timeout: 4000 },
  )
}

beforeEach(async () => {
  vi.clearAllMocks()
  setActivePinia(createPinia())
  await db.gameResults.clear()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('importing game results', () => {
  it('imports a single exported result', async () => {
    const result = makeResult(1)
    await importText(JSON.stringify(result))

    expect(toast.success).toHaveBeenCalledWith('Imported 1 game result')
    expect(await db.gameResults.toArray()).toEqual([result])
    expect(wrapper!.text()).not.toContain('No game history yet')
  })

  it('imports the array "Export all" writes', async () => {
    const results = [
      makeResult(1),
      makeResult(2),
    ]
    await importText(JSON.stringify(results))

    expect(toast.success).toHaveBeenCalledWith('Imported 2 game results')
    expect(await db.gameResults.orderBy('finishedAt').toArray()).toEqual(results)
  })

  it('imports a file whose rounds still carry `trackSourceId`', async () => {
    const round = {
      roundNumber: 1,
      trackId: 'song-1',
      trackName: 'Song',
      trackArtists: ['Artist'],
      albumName: 'Album',
      teamScores: [],
    }
    const result = makeResult(1)
    await importText(JSON.stringify({
      ...result,
      rounds: [
        { ...round, trackSourceId: 'song-1' },
      ],
    }))

    expect(toast.success).toHaveBeenCalledWith('Imported 1 game result')
    expect(await db.gameResults.toArray()).toEqual([
      {
        ...result,
        rounds: [round],
      },
    ])
  })

  it('imports nothing and says which entry is broken', async () => {
    await importText(JSON.stringify([
      makeResult(1),
      {
        ...makeResult(2),
        teams: 'Red',
      },
    ]))

    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/^Invalid game result #1: teams: /))
    expect(await db.gameResults.count()).toBe(0)
  })

  it('reports a file that is not JSON', async () => {
    await importText('not json')

    expect(toast.error).toHaveBeenCalled()
    expect(await db.gameResults.count()).toBe(0)
  })
})
