import type { VueWrapper } from '@vue/test-utils'
import type { FrozenNavidromeTrack } from '@/services/navidromeGameSource'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { toast } from 'vue-sonner'
import { db } from '@/db'
import { gameRepository } from '@/repositories'
import { setSession } from '@/services/navidrome'
import { useMusicPlayerStore } from '@/stores'
import LocalGameLayout from '../../layout/LocalGameLayout.vue'
import { useCurrentGameStore, useGameFlowStore } from '../../stores'
import { startTeamGame } from '../../stores/__tests__/gameFixtures'
import NavidromeGameSourcePicker from '../components/NavidromeGameSourcePicker.vue'
import TeamManager from '../components/TeamManager.vue'
import LocalSetupView from '../LocalSetupView.vue'

const track: FrozenNavidromeTrack = {
  id: 'a',
  overlayKey: 'a',
  title: 'a',
  playbackRange: null,
  fields: {},
}

vi.mock('@/services', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services')>()
  return {
    ...actual,
    NavidromeGameSourceService: {
      ...actual.NavidromeGameSourceService,
      materializePool: async () => ({
        tracks: [track],
        tagsError: null,
      }),
    },
  }
})

let wrapper: VueWrapper | null = null

/** How many unfinished games Home has found each time it was opened. */
let gamesInHome: number[]

/** What the way into the round waits for, as it does for the guard and the page to load. */
let enterRound: () => Promise<void>

const Home = {
  async mounted() {
    gamesInHome.push((await gameRepository.getUnfinished()).length)
  },
  template: '<p>Home</p>',
}

/** Opens the setup and fills it in, up to an active "Play!". */
async function openFilledSetup() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Home },
      {
        path: '/local',
        component: LocalGameLayout,
        children: [
          { path: 'setup', name: 'localSetup', component: LocalSetupView },
          {
            path: ':id/round',
            name: 'localRound',
            beforeEnter: () => enterRound(),
            component: { template: '<p>Round</p>' },
          },
        ],
      },
    ],
  })
  await router.push('/local/setup')
  wrapper = mount(RouterView, {
    attachTo: document.body,
    global: {
      plugins: [router],
      stubs: {
        PreviewPlayer: true,
        SettingsButton: true,
        NavidromeGameSourcePicker: true,
        TeamManager: true,
        LocalGameSettingsForm: true,
      },
    },
  })
  wrapper.findComponent(TeamManager).vm.$emit('update:modelValue', [
    { name: 'Red' },
  ])
  wrapper.findComponent(NavidromeGameSourcePicker).vm.$emit('update:selected', [
    { type: 'album', id: 'album', name: 'Album' },
  ])
  await vi.waitFor(() => expect(wrapper!.get('button[type="submit"]').text()).toBe('Play!'), { timeout: 3000 })
  return router
}

/** Makes the `nth` save of a game wait for the returned function. */
function holdSave(nth: number) {
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  const { save } = gameRepository
  let saves = 0
  vi.spyOn(gameRepository, 'save').mockImplementation(async (game) => {
    if (++saves === nth)
      await held
    await save(game)
  })
  return release
}

beforeEach(async () => {
  localStorage.clear()
  vi.stubGlobal('innerWidth', 1920)
  setActivePinia(createPinia())
  await db.localGames.clear()
  setSession({
    baseUrl: 'http://localhost:4533',
    username: 'admin',
    subsonicSalt: 'c19b2d',
    subsonicToken: 'token',
    jwt: 'jwt',
    serverVersion: '0.63.2',
  })
  useMusicPlayerStore().player = {} as never
  gamesInHome = []
  enterRound = async () => {}
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('starting a game', () => {
  function expectNothingStarted(router: Awaited<ReturnType<typeof openFilledSetup>>) {
    expect(router.currentRoute.value.name).toBe('home')
    expect(useCurrentGameStore().game).toBeNull()
    expect(gamesInHome).toEqual([0])
  }

  it('saves the game with its first round and opens it', async () => {
    vi.spyOn(useMusicPlayerStore(), 'turnOn').mockResolvedValue()
    const router = await openFilledSetup()

    await wrapper!.get('form').trigger('submit')

    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('localRound'))
    const [game] = await db.localGames.toArray()
    expect(router.currentRoute.value.params.id).toBe(game.id)
    expect(game.currentRound).toBe(1)
  })

  it('comes to nothing when the player leaves while the player is turning on', async () => {
    let turnedOn!: () => void
    vi.spyOn(useMusicPlayerStore(), 'turnOn').mockReturnValue(new Promise((resolve) => {
      turnedOn = resolve
    }))
    const router = await openFilledSetup()

    await wrapper!.get('form').trigger('submit')
    await router.push('/')
    turnedOn()
    await flushPromises()
    await vi.waitFor(() => expect(gamesInHome).toHaveLength(1))

    expect(await db.localGames.count()).toBe(0)
    expectNothingStarted(router)
  })

  it.each([
    { nth: 1, what: 'the new game' },
    { nth: 2, what: 'its first round' },
  ])('comes to nothing when the player leaves while $what is being saved', async ({ nth }) => {
    vi.spyOn(useMusicPlayerStore(), 'turnOn').mockResolvedValue()
    const release = holdSave(nth)
    const router = await openFilledSetup()

    await wrapper!.get('form').trigger('submit')
    await vi.waitFor(() => expect(gameRepository.save).toHaveBeenCalledTimes(nth))
    const leaving = router.push('/')
    await flushPromises()
    release()
    await leaving
    await vi.waitFor(() => expect(gamesInHome).toHaveLength(1))
    await flushPromises()

    expect(await db.localGames.count()).toBe(0)
    expectNothingStarted(router)
  })

  it('can be tried again when leaving was called off', async () => {
    const turnOns: (() => void)[] = []
    vi.spyOn(useMusicPlayerStore(), 'turnOn').mockImplementation(() => new Promise((resolve) => {
      turnOns.push(resolve)
    }))
    const router = await openFilledSetup()
    const stay = router.beforeEach(to => to.name !== 'home')

    await wrapper!.get('form').trigger('submit')
    await router.push('/')
    turnOns[0]()
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('localSetup')
    expect(await db.localGames.count()).toBe(0)
    stay()

    await wrapper!.get('form').trigger('submit')
    turnOns[1]()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('localRound'))
    expect(await db.localGames.count()).toBe(1)
  })

  /** Starts a game and stops on the way into its round, until `enter` is called. */
  async function stopBeforeRound() {
    vi.spyOn(useMusicPlayerStore(), 'turnOn').mockResolvedValue()
    let enter!: () => void
    enterRound = vi.fn(() => new Promise<void>((resolve) => {
      enter = resolve
    }))
    const router = await openFilledSetup()
    await wrapper!.get('form').trigger('submit')
    await vi.waitFor(() => expect(enterRound).toHaveBeenCalled())
    expect((await db.localGames.toArray())[0].currentRound).toBe(1)
    return {
      router,
      enter: () => enter(),
    }
  }

  it('comes to nothing when the player leaves while the round is opening', async () => {
    const { router, enter } = await stopBeforeRound()

    await router.push('/')
    enter()
    await vi.waitFor(() => expect(gamesInHome).toHaveLength(1))
    await flushPromises()

    expect(await db.localGames.count()).toBe(0)
    expectNothingStarted(router)
  })

  it('can be tried again when leaving was called off while the round was opening', async () => {
    const { router, enter } = await stopBeforeRound()
    const stay = router.beforeEach(to => to.name !== 'home')

    await router.push('/')
    enter()
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('localSetup')
    expect(await db.localGames.count()).toBe(0)
    stay()

    enterRound = async () => {}
    await vi.waitFor(() => expect(wrapper!.get('button[type="submit"]').text()).toBe('Play!'))
    await wrapper!.get('form').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('localRound'))
    expect(await db.localGames.count()).toBe(1)
  })

  /** The new game is saved, and saving its first round fails once the returned function is called. */
  function failFirstRound() {
    let fail!: () => void
    const { save } = gameRepository
    vi.spyOn(gameRepository, 'save')
      .mockImplementationOnce(save)
      .mockReturnValueOnce(new Promise((_, reject) => {
        fail = () => reject(new Error('Disk full'))
      }))
    return fail
  }

  it('leaves no game behind when its first round cannot be saved', async () => {
    vi.spyOn(useMusicPlayerStore(), 'turnOn').mockResolvedValue()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const reported = vi.spyOn(toast, 'error')
    const fail = failFirstRound()
    const router = await openFilledSetup()

    await wrapper!.get('form').trigger('submit')
    await vi.waitFor(() => expect(gameRepository.save).toHaveBeenCalledTimes(2))
    fail()

    await vi.waitFor(() => expect(reported).toHaveBeenCalledExactlyOnceWith('Failed to create game'))
    await vi.waitFor(() => expect(wrapper!.get('button[type="submit"]').text()).toBe('Play!'))
    expect(await db.localGames.count()).toBe(0)
    expect(useCurrentGameStore().game).toBeNull()
    expect(router.currentRoute.value.name).toBe('localSetup')
  })

  it('leaves no game behind when its first round cannot be saved after the player has left', async () => {
    vi.spyOn(useMusicPlayerStore(), 'turnOn').mockResolvedValue()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fail = failFirstRound()
    const router = await openFilledSetup()

    await wrapper!.get('form').trigger('submit')
    await vi.waitFor(() => expect(gameRepository.save).toHaveBeenCalledTimes(2))
    const leaving = router.push('/')
    await flushPromises()
    fail()
    await leaving
    await vi.waitFor(() => expect(gamesInHome).toHaveLength(1))
    await flushPromises()

    expect(await db.localGames.count()).toBe(0)
    expectNothingStarted(router)
  })

  it('does not touch the game opened in the meantime when the start fails', async () => {
    const { currentGame } = await startTeamGame({ gameMode: 'random' })
    const { id } = currentGame.game!
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let fail!: () => void
    vi.spyOn(useMusicPlayerStore(), 'turnOn').mockReturnValue(new Promise((_, reject) => {
      fail = () => reject(new Error('No audio'))
    }))
    const router = await openFilledSetup()

    await wrapper!.get('form').trigger('submit')
    await router.push(`/local/${id}/round`)
    // What the view of the round does.
    await useGameFlowStore().resumeGame(id)
    fail()
    await flushPromises()

    expect(currentGame.game?.id).toBe(id)
    expect(await db.localGames.count()).toBe(1)
  })
})
