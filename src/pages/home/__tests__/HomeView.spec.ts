import type { VueWrapper } from '@vue/test-utils'
import type { LocalGame } from '@/db/schemas'
import { DOMWrapper, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db'
import { defaultLocalGameSettings } from '@/lib/gameSettings'
import { useCurrentGameStore, useGameFlowStore } from '@/pages/game/stores'
import { gameRepository } from '@/repositories'
import HomeView from '../HomeView.vue'

const push = vi.hoisted(() => vi.fn())
vi.mock('vue-router', async importOriginal => ({
  ...await importOriginal<typeof import('vue-router')>(),
  useRouter: () => ({ push }),
}))

let wrapper: VueWrapper | null = null

function makeGame(id: string, createdAt: number, currentRound: number, status: LocalGame['status'] = 'playing'): LocalGame {
  return {
    id,
    createdAt,
    status,
    teams: [],
    settings: {
      ...defaultLocalGameSettings(),
      saveGame: true,
    },
    currentRound,
    trackPoolState: {
      availableTrackIds: [],
      playedTrackIds: [],
    },
    currentSkippedDimensionIds: [],
    roundPhase: 'playing',
    rounds: [],
    navidromeTracks: {},
    navidromeSources: [],
    minDistances: [],
  }
}

function buttonWith(text: string) {
  return wrapper!.findAll('button').find(button => button.text() === text)
}

/** The dialog is teleported out of the wrapper. */
function savedGameRows() {
  return new DOMWrapper(document.body).findAll('[role="dialog"] .cursor-pointer')
}

async function openSavedGames() {
  wrapper = mount(HomeView, {
    attachTo: document.body,
    global: {
      stubs: { RouterLink: RouterLinkStub },
    },
  })
  await buttonWith('Play')!.trigger('click')
  await vi.waitFor(() => expect(buttonWith('Continue local')).toBeDefined())
  await buttonWith('Continue local')!.trigger('click')
  await vi.waitFor(() => expect(savedGameRows().length).toBeGreaterThan(0))
}

beforeEach(async () => {
  push.mockClear()
  setActivePinia(createPinia())
  await db.localGames.clear()
  await db.localGames.bulkPut([
    makeGame('older', 1, 3),
    makeGame('newer', 2, 7),
    makeGame('finished', 3, 9, 'finished'),
  ])
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.restoreAllMocks()
})

describe('saved games', () => {
  it('should list the unfinished games, the newest first, and resume the clicked one', async () => {
    await openSavedGames()

    const rows = savedGameRows()
    expect(rows.map(row => row.text().match(/Round \d+/)?.[0])).toEqual(['Round 7', 'Round 3'])

    await rows[1].trigger('click')
    expect(push).toHaveBeenCalledWith('/game/older/round')
  })

  it.each([
    {
      hosted: '1234',
      opened: {
        name: 'roomHostRound',
        params: { id: '1234', gameId: 'newer' },
      },
    },
    { hosted: '5678', opened: '/game/newer/round' },
    { hosted: null, opened: '/game/newer/round' },
  ])('should resume a game of room 1234 as $opened when this tab hosts $hosted', async ({ hosted, opened }) => {
    await db.localGames.update('newer', { roomId: '1234' })
    sessionStorage.setItem('room_sessions', JSON.stringify(hosted && {
      [hosted]: { token: 'secret', playerId: 'host', isHost: true },
    }))
    setActivePinia(createPinia())
    await openSavedGames()

    await savedGameRows()[0].trigger('click')
    expect(push).toHaveBeenCalledExactlyOnceWith(opened)
    sessionStorage.clear()
  })

  it('should delete a game from the list and from the database', async () => {
    await openSavedGames()

    await savedGameRows()[0].find('button').trigger('click')

    await vi.waitFor(() => expect(savedGameRows()).toHaveLength(1))
    expect(savedGameRows()[0].text()).toContain('Round 3')
    expect((await db.localGames.toCollection().primaryKeys()).sort()).toEqual(['finished', 'older'])
    expect(push).not.toHaveBeenCalled()
  })

  it('should not get a deleted game back from a resume the player did not wait for', async () => {
    const gameFlowStore = useGameFlowStore()
    const game = await gameRepository.get('newer')
    let answer!: (game: LocalGame | undefined) => void
    vi.spyOn(gameRepository, 'get').mockReturnValueOnce(new Promise((resolve) => {
      answer = resolve
    }))
    const resumed = gameFlowStore.resumeGame('newer')
    // What the layout of a local game does on leaving it.
    gameFlowStore.clearGame()
    await openSavedGames()

    await savedGameRows()[0].find('button').trigger('click')
    await vi.waitFor(() => expect(savedGameRows()).toHaveLength(1))
    answer(game)
    await resumed

    expect(useCurrentGameStore().game).toBeNull()
    expect(await db.localGames.get('newer')).toBeUndefined()
  })
})
