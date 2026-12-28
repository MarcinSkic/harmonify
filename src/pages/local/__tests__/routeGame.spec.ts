import type { VueWrapper } from '@vue/test-utils'
import type { LocalGame } from '@/db/schemas'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { db } from '@/db'
import { defaultLocalGameSettings } from '@/lib/gameSettings'
import { gameRepository } from '@/repositories'
import { setSession } from '@/services/navidrome'
import { useMusicPlayerStore } from '@/stores'
import LocalGameLayout from '../layout/LocalGameLayout.vue'
import LocalResultView from '../result/LocalResultView.vue'
import LocalRoundView from '../round/LocalRoundView.vue'
import LocalSetupView from '../setup/LocalSetupView.vue'
import { useCurrentGameStore, useGameFlowStore } from '../stores'

let wrapper: VueWrapper | null = null

/** Every text the page has shown, so that something shown for a moment only is caught too. */
let shown: string[]
let observer: MutationObserver

/** At the leaderboard, which both views show by the name of the team. */
function makeGame(id: string, teamName: string): LocalGame {
  return {
    id,
    createdAt: 1,
    status: 'playing',
    teams: [
      {
        id: `team-${id}`,
        name: teamName,
        score: 0,
        roundScores: [],
        disabled: false,
      },
    ],
    settings: {
      ...defaultLocalGameSettings(),
      saveGame: false,
    },
    currentRound: 1,
    trackPoolState: { availableTrackIds: [], playedTrackIds: [] },
    currentTeamId: `team-${id}`,
    currentSkippedDimensionIds: [],
    roundPhase: 'leaderboard',
    rounds: [],
    navidromeTracks: {},
    navidromeSources: [],
    minDistances: [],
  }
}

/** The local routes under their real layout, without the guards: these specs are about the views. */
async function openPage(path: string) {
  const empty = {
    render: () => null,
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: empty },
      {
        path: '/local',
        component: LocalGameLayout,
        children: [
          { path: 'setup', name: 'localSetup', component: LocalSetupView },
          { path: ':id/round', name: 'localRound', component: LocalRoundView },
          { path: ':id/result', name: 'localResult', component: LocalResultView },
        ],
      },
    ],
  })
  await router.push(path)
  wrapper = mount(RouterView, {
    attachTo: document.body,
    global: {
      plugins: [router],
      stubs: {
        PreviewPlayer: true,
        SettingsButton: true,
        AudioVisualizer: true,
        NavidromeGameSourcePicker: true,
        TeamManager: true,
        LocalGameSettingsForm: true,
        LocalLeaderboard: {
          props: ['teams'],
          template: '<p>Scores of {{ teams[0].name }}</p>',
        },
        GameResultTabs: {
          props: ['teams'],
          template: '<p>Scores of {{ teams[0].name }}</p>',
        },
      },
    },
  })
  shown.push(document.body.textContent!)
  return router
}

/** Reads the game at once, but hands it over only when the returned function is called. */
function holdNextRead() {
  let answer!: () => void
  const held = new Promise<void>((resolve) => {
    answer = resolve
  })
  const { get } = gameRepository
  vi.spyOn(gameRepository, 'get').mockImplementationOnce(async (id) => {
    const game = await get(id)
    await held
    return game
  })
  return async () => {
    answer()
    await vi.mocked(gameRepository.get).mock.results[0].value
    await flushPromises()
  }
}

beforeEach(async () => {
  setActivePinia(createPinia())
  await db.localGames.clear()
  await db.localGames.bulkPut([
    makeGame('x', 'Xenon'),
    makeGame('y', 'Yttrium'),
  ])
  shown = []
  observer = new MutationObserver(() => shown.push(document.body.textContent!))
  observer.observe(document.body, { childList: true, subtree: true, characterData: true })
})

afterEach(() => {
  observer.disconnect()
  wrapper?.unmount()
  wrapper = null
  vi.restoreAllMocks()
})

describe.each([
  { page: 'round', turnsPlayerOn: true },
  { page: 'result', turnsPlayerOn: false },
])('the $page of a local game', ({ page, turnsPlayerOn }) => {
  function spyOnTurnOn() {
    return vi.spyOn(useMusicPlayerStore(), 'turnOn')
  }

  it('resumes the game from the route after a reload', async () => {
    const turnOn = spyOnTurnOn()
    await openPage(`/local/y/${page}`)

    await vi.waitFor(() => expect(document.body.textContent).toContain('Yttrium'))
    expect(turnOn).toHaveBeenCalledTimes(turnsPlayerOn ? 1 : 0)
  })

  it('uses the game the store already holds without reading it again', async () => {
    await useGameFlowStore().resumeGame('y')
    const turnOn = spyOnTurnOn()
    const get = vi.spyOn(gameRepository, 'get')
    await openPage(`/local/y/${page}`)

    expect(shown[0]).toContain('Yttrium')
    await flushPromises()
    expect(get).not.toHaveBeenCalled()
    expect(turnOn).toHaveBeenCalledTimes(turnsPlayerOn ? 1 : 0)
  })

  it('resumes the game from the route when the store holds another, never showing that one', async () => {
    await useGameFlowStore().resumeGame('x')
    const answer = holdNextRead()
    await openPage(`/local/y/${page}`)

    await flushPromises()
    // Neither in the view nor in the header of the layout.
    expect(document.body.textContent).not.toContain('Xenon')

    await answer()
    expect(document.body.textContent).toContain('Scores of Yttrium')
    expect(useCurrentGameStore().game!.id).toBe('y')
    expect(shown.join()).not.toContain('Scores of Xenon')
  })

  it('goes to the setup when there is no such game', async () => {
    const turnOn = spyOnTurnOn()
    const router = await openPage(`/local/missing/${page}`)

    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('localSetup'))
    expect(turnOn).not.toHaveBeenCalled()
  })

  it.each(['x', 'missing'])('does nothing when the player leaves before the game "%s" is read', async (id) => {
    const turnOn = spyOnTurnOn()
    const answer = holdNextRead()
    const router = await openPage(`/local/${id}/${page}`)
    await router.push('/')

    await answer()

    expect(useCurrentGameStore().game).toBeNull()
    expect(router.currentRoute.value.name).toBe('home')
    expect(turnOn).not.toHaveBeenCalled()
  })

  it('opens the next game when the previous one was left before it was read', async () => {
    const answer = holdNextRead()
    const router = await openPage(`/local/x/${page}`)
    await router.push('/')
    await answer()

    await router.push(`/local/y/${page}`)

    await vi.waitFor(() => expect(document.body.textContent).toContain('Yttrium'))
    expect(shown.join()).not.toContain('Xenon')
  })

  // The layout stays, so its own cleaning up on leaving does not run here.
  it('does not act on the answer after going back to the setup', async () => {
    const turnOn = spyOnTurnOn()
    const answer = holdNextRead()
    const router = await openPage(`/local/x/${page}`)
    await router.push('/local/setup')

    await answer()

    expect(router.currentRoute.value.name).toBe('localSetup')
    expect(turnOn).not.toHaveBeenCalled()
  })

  it('shows the game from the address after a jump between two games', async () => {
    const router = await openPage(`/local/x/${page}`)
    await vi.waitFor(() => expect(document.body.textContent).toContain('Scores of Xenon'))
    shown = []

    await router.push(`/local/y/${page}`)

    await vi.waitFor(() => expect(document.body.textContent).toContain('Scores of Yttrium'))
    expect(useCurrentGameStore().game!.id).toBe('y')
    expect(shown.join()).not.toContain('Xenon')

    router.back()
    await vi.waitFor(() => expect(document.body.textContent).toContain('Scores of Xenon'))
  })

  it('goes to the setup after a jump to a game that does not exist', async () => {
    const router = await openPage(`/local/x/${page}`)
    await vi.waitFor(() => expect(document.body.textContent).toContain('Scores of Xenon'))

    await router.push(`/local/missing/${page}`)

    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('localSetup'))
    expect(useCurrentGameStore().game).toBeNull()
  })

  it('leaves the game behind when going back to the setup, and can resume it', async () => {
    const router = await openPage(`/local/x/${page}`)
    await vi.waitFor(() => expect(document.body.textContent).toContain('Round 1'))

    await router.push('/local/setup')

    expect(useCurrentGameStore().game).toBeNull()
    expect(document.body.textContent).toContain('Local Game')
    expect(document.body.textContent).not.toContain('Round 1')
    expect((await gameRepository.getUnfinished()).map(({ id }) => id)).toContain('x')

    await router.push('/')
    await router.push(`/local/x/${page}`)
    await vi.waitFor(() => expect(document.body.textContent).toContain('Scores of Xenon'))
  })
})

it('stops the track of the old game on a jump between the rounds of two games', async () => {
  setSession({
    baseUrl: 'http://localhost:4533',
    username: 'admin',
    subsonicSalt: 'c19b2d',
    subsonicToken: 'token',
    jwt: 'jwt',
    serverVersion: '0.63.2',
  })
  await db.localGames.bulkPut(['x', 'y'].map(id => ({
    ...makeGame(id, id),
    roundPhase: 'playing' as const,
    currentTrackId: `track-${id}`,
    navidromeTracks: {
      [`track-${id}`]: {
        id: `track-${id}`,
        overlayKey: id,
        title: id,
        playbackRange: null,
        fields: {},
      },
    },
  })))
  const router = await openPage('/local/x/round')
  await vi.waitFor(() => expect(document.body.textContent).toContain('Show answer'))
  const pause = vi.spyOn(useMusicPlayerStore(), 'pause')

  await router.push('/local/y/round')

  await vi.waitFor(() => expect(useGameFlowStore().currentTrack?.id).toBe('track-y'))
  expect(pause).toHaveBeenCalled()
})

describe('finishing the game from the quit dialog', () => {
  /** Clicks `button` in the dialog of Xenon's round; the game is saved once `release` is called. */
  async function finishSlowly(button: string) {
    const router = await openPage('/local/x/round')
    await vi.waitFor(() => expect(document.body.textContent).toContain('Scores of Xenon'))
    let release!: () => void
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    const { save } = gameRepository
    vi.spyOn(gameRepository, 'save').mockImplementationOnce(async (game) => {
      await held
      await save(game)
    })

    await wrapper!.get('button:has(.lucide-x)').trigger('click')
    const choice = [
      ...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
    ].find(el => el.textContent!.trim() === button)!
    choice.click()
    await vi.waitFor(() => expect(gameRepository.save).toHaveBeenCalled())

    return {
      router,
      async release() {
        release()
        await vi.waitFor(async () => expect((await db.localGames.get('x'))!.status).toBe('finished'))
        await flushPromises()
      },
    }
  }

  it.each([
    { button: 'Finish early', page: 'localResult' },
    { button: 'Quit', page: 'home' },
  ])('goes to $page after "$button"', async ({ button, page }) => {
    const { router, release } = await finishSlowly(button)

    await release()

    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe(page))
  })

  it.each(['Finish early', 'Quit'])('stays where the player went before "%s" was saved', async (button) => {
    const { router, release } = await finishSlowly(button)
    await router.push('/local/y/round')
    await vi.waitFor(() => expect(document.body.textContent).toContain('Scores of Yttrium'))

    await release()

    expect(router.currentRoute.value.fullPath).toBe('/local/y/round')
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })
})
