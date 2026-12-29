import type { VueWrapper } from '@vue/test-utils'
import type { GameState, Room } from '@/types'
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { toast } from 'vue-sonner'
import { db } from '@/db'
import { NavidromeService } from '@/services'
import { FakeWebSocket, installFakeWebSocket, makeRoom } from '@/services/__tests__/fakeWebSocket'
import { setSession } from '@/services/navidrome'
import { useMusicPlayerStore, useRoomStore } from '@/stores'
import LocalGameLayout from '../layout/LocalGameLayout.vue'
import LocalResultView from '../result/LocalResultView.vue'
import AddTeamInline from '../round/components/AddTeamInline.vue'
import ScoringForm from '../round/components/ScoringForm.vue'
import TakeOverModal from '../round/components/TakeOverModal.vue'
import LocalRoundView from '../round/LocalRoundView.vue'
import { useCurrentGameStore, useGameFlowStore } from '../stores'
import { pool, SESSION, startTeamGame } from '../stores/__tests__/gameFixtures'
import { toGameState } from '../stores/gameState'

vi.mock('@/services', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services')>()
  return {
    ...actual,
    NavidromeService: {
      ...actual.NavidromeService,
      getPublicCoverUrl: vi.fn(),
    },
  }
})

const getCover = vi.mocked(NavidromeService.getPublicCoverUrl)

let wrapper: VueWrapper | null = null

/** What the players have been shown, in order. */
function announced(): GameState[] {
  return FakeWebSocket.sockets.flatMap(socket => socket.sent)
    .flatMap(message => message.type === 'publishGame' && message.data
      ? [message.data]
      : [])
}

/** The room as the game knows it, with more teams when given. */
function roomOf(teams: Room['teams'] = []): Partial<Room> {
  const own = useCurrentGameStore().game!.teams.map(({ id, name }) => ({ id, name }))
  return {
    teams: [
      ...own,
      ...teams,
    ],
  }
}

async function openGame(path: (gameId: string) => string, settings: Parameters<typeof startTeamGame>[0] = { gameMode: 'random' }) {
  await startTeamGame(settings)
  const id = useCurrentGameStore().game!.id
  void useRoomStore().enter('1234')
  FakeWebSocket.last.join({ isHost: true }, roomOf())

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/',
        name: 'home',
        component: { template: '<p>Home</p>' },
      },
      {
        path: '/room/:id',
        component: LocalGameLayout,
        props: { inRoom: true },
        children: [
          {
            path: 'setup',
            name: 'roomHostSetup',
            component: { template: '<p>Setup</p>' },
          },
          {
            path: 'game/:gameId/round',
            name: 'roomHostRound',
            component: LocalRoundView,
            props: { inRoom: true },
          },
          {
            path: 'game/:gameId/result',
            name: 'roomHostResult',
            component: LocalResultView,
            props: { inRoom: true },
          },
        ],
      },
      {
        path: '/game',
        component: LocalGameLayout,
        children: [
          { path: ':id/round', name: 'gameRound', component: LocalRoundView },
        ],
      },
    ],
  })
  await router.push(path(id))
  wrapper = mount(RouterView, {
    attachTo: document.body,
    global: {
      plugins: [router],
      stubs: {
        PreviewPlayer: true,
        SettingsButton: true,
        LocalPlaybackControls: true,
        AudioVisualizer: true,
        ScoringForm: true,
      },
    },
  })
  await flushPromises()
  return {
    router,
    gameFlow: useGameFlowStore(),
    id,
  }
}

const ROUND = (id: string) => `/room/1234/game/${id}/round`

function pageButton(text: string) {
  return new DOMWrapper(document.body).findAll('button').find(button => button.text() === text)!
}

beforeEach(async () => {
  localStorage.clear()
  sessionStorage.clear()
  installFakeWebSocket()
  setActivePinia(createPinia())
  setSession(SESSION)
  await db.localGames.clear()
  vi.spyOn(useMusicPlayerStore(), 'turnOn').mockResolvedValue()
  getCover.mockReset().mockResolvedValue(null)
  for (const track of pool)
    track.albumId = `album-${track.id}`
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  useRoomStore().disconnect()
  for (const track of pool)
    delete track.albumId
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('showing the game to the players', () => {
  it('follows it, one message for each change', async () => {
    const { gameFlow } = await openGame(ROUND)
    await gameFlow.showAnswer()
    await flushPromises()
    await gameFlow.submitScores(new Map([
      [useCurrentGameStore().game!.teams[0].id, 5],
    ]))
    await gameFlow.showLeaderboard()
    await flushPromises()

    const states = announced()
    expect([
      ...new Set(states.map(state => state.phase)),
    ]).toEqual(['playing', 'scoring', 'leaderboard'])
    expect(states[0].track).toBeNull()
    expect(states.at(-1)!.standings![0]).toMatchObject({ score: 5, roundPoints: 5 })
    for (const [index, state] of states.slice(1).entries())
      expect(state).not.toEqual(states[index])
  })

  it('says everything again after a reconnect, and nothing without a connection', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout'],
    })
    const { gameFlow } = await openGame(ROUND)
    expect(announced()).toHaveLength(1)

    FakeWebSocket.last.drop()
    await flushPromises()
    await gameFlow.showAnswer()
    await flushPromises()
    expect(announced()).toHaveLength(1)

    vi.advanceTimersByTime(500)
    vi.useRealTimers()
    FakeWebSocket.last.join({ isHost: true }, roomOf())
    await flushPromises()
    expect(FakeWebSocket.last.sent).toEqual([
      {
        type: 'publishGame',
        data: expect.objectContaining({ phase: 'scoring' }),
      },
    ])
  })

  it('stops when the room is opened in another tab', async () => {
    const { gameFlow } = await openGame(ROUND)
    FakeWebSocket.last.drop(4001)
    await gameFlow.showAnswer()
    await flushPromises()
    expect(announced()).toHaveLength(1)
    expect(FakeWebSocket.sockets).toHaveLength(1)
    expect(wrapper!.text()).toContain('This room is open in another tab')
  })

  describe('that is over', () => {
    const RESULT = (id: string) => `/room/1234/game/${id}/result`

    /** Opens the result with `gameId` announced in the room, `null` for none. */
    async function openResult(gameId: (id: string) => string | null) {
      await openGame(RESULT)
      const game = useCurrentGameStore().game!
      const other = gameId(game.id)
      const state = toGameState(game, { hideScores: false, coverUrl: null })!
      FakeWebSocket.last.sent = []
      FakeWebSocket.last.receive({
        type: 'room',
        data: makeRoom({
          ...roomOf(),
          game: other
            ? { ...state, gameId: other, phase: 'finished' }
            : null,
        }),
      })
      await flushPromises()
      await useGameFlowStore().finishGame()
      await flushPromises()
    }

    it.each([
      {
        of: 'the same game',
        gameId: (id: string) => id,
      },
      {
        of: 'no game',
        gameId: () => null,
      },
    ])('shows the result to a room with $of', async ({ gameId }) => {
      await openResult(gameId)
      expect(announced().at(-1)?.phase).toBe('finished')
    })

    it('does not replace a different game, unless the room turns out to have none', async () => {
      await openResult(() => 'newer')
      expect(announced()).toEqual([])

      FakeWebSocket.last.receive({
        type: 'room',
        data: makeRoom(roomOf()),
      })
      await flushPromises()
      expect(announced()).toMatchObject([
        { phase: 'finished' },
      ])
    })
  })

  it('replaces a finished game with the next one, up to its end', async () => {
    const { gameFlow, id } = await openGame(ROUND)
    const finished = toGameState({
      ...useCurrentGameStore().game!,
      id: 'previous',
      status: 'finished',
    }, { hideScores: false, coverUrl: null })
    FakeWebSocket.last.receive({
      type: 'room',
      data: makeRoom({
        ...roomOf(),
        game: finished,
      }),
    })
    await gameFlow.showAnswer()
    await flushPromises()
    expect(announced().at(-1)).toMatchObject({ gameId: id, phase: 'scoring' })

    FakeWebSocket.last.receive({
      type: 'room',
      data: makeRoom({
        ...roomOf(),
        game: announced().at(-1)!,
      }),
    })
    await gameFlow.finishGame()
    await flushPromises()
    expect(announced().at(-1)).toMatchObject({ gameId: id, phase: 'finished' })
  })

  it('leaves a local game alone, even with a room connected', async () => {
    await openGame(id => `/game/${id}/round`)
    await useGameFlowStore().showAnswer()
    await flushPromises()
    expect(FakeWebSocket.last.sent).toEqual([])
    expect(getCover).not.toHaveBeenCalled()
  })
})

describe('the cover for the players', () => {
  it('goes out with the answer, and is not saved', async () => {
    getCover.mockResolvedValue('http://navidrome.test/share/img/x')
    const { gameFlow } = await openGame(ROUND)
    expect(getCover).toHaveBeenCalledExactlyOnceWith(`album-${useCurrentGameStore().game!.currentTrackId}`)
    expect(JSON.stringify(announced())).not.toContain('share/img')

    await gameFlow.showAnswer()
    await flushPromises()
    expect(announced().at(-1)!.track!.coverUrl).toBe('http://navidrome.test/share/img/x')
    expect(JSON.stringify(await db.localGames.toArray())).not.toContain('share/img')
  })

  it('is missing without a word when the server refuses it', async () => {
    const logged = vi.spyOn(console, 'error')
    const reported = vi.spyOn(toast, 'error')
    getCover.mockRejectedValue(new Error('No such album'))
    const { gameFlow } = await openGame(ROUND)
    await gameFlow.showAnswer()
    await flushPromises()
    expect(announced().at(-1)!.track!.coverUrl).toBeNull()
    expect(logged).not.toHaveBeenCalled()
    expect(reported).not.toHaveBeenCalled()
  })

  it('of the previous track is ignored when it comes too late', async () => {
    let answerFirst!: (url: string) => void
    getCover.mockReturnValueOnce(new Promise((resolve) => {
      answerFirst = resolve
    }))
    const { gameFlow } = await openGame(ROUND)
    await gameFlow.nextRound()
    await flushPromises()
    answerFirst('http://navidrome.test/share/img/old')
    await gameFlow.showAnswer()
    await flushPromises()
    expect(JSON.stringify(announced())).not.toContain('share/img/old')
  })
})

describe('the answers of the players', () => {
  /** The server lets the host know of the round it was told of, with the answers to it. */
  async function answer(...answers: [team: number, text: string][]) {
    const { teams } = useCurrentGameStore().game!
    FakeWebSocket.last.receive({
      type: 'room',
      data: makeRoom({
        ...roomOf(),
        game: announced().at(-1)!,
        answeredTeamIds: answers.map(([team]) => teams[team].id),
      }),
    })
    FakeWebSocket.last.receive({
      type: 'answers',
      data: answers.map(([team, text]) => ({
        teamId: teams[team].id,
        playerId: 'p',
        nickname: `Nick${team}`,
        text,
      })),
    })
    await flushPromises()
  }

  function listed() {
    return wrapper!.findAll('ol[aria-label="Teams that answered"] > li').map(item => item.text())
  }

  const scored = () => wrapper!.findComponent(ScoringForm).props('roomAnswers')

  it('are listed by team while playing, in the order they came, without the text', async () => {
    const { gameFlow } = await openGame(ROUND)
    expect(listed()).toEqual([])
    await answer([1, 'Take On Me'], [0, 'Africa'])
    expect(listed()).toEqual([
      expect.stringContaining('Blue'),
      expect.stringContaining('Red'),
    ])
    expect(wrapper!.text()).not.toMatch(/Take On Me|Africa/)

    await gameFlow.showAnswer()
    await flushPromises()
    expect(scored()).toMatchObject([
      { text: 'Take On Me', nickname: 'Nick1' },
      { text: 'Africa' },
    ])
  })

  it('are readable at once when the host sees the answer', async () => {
    await openGame(ROUND, { gameMode: 'random', hostSeesAnswer: true })
    await answer([1, 'Take On Me'])
    expect(listed()[0]).toMatch(/Blue.*Take On Me/s)
  })

  it('do not pass to the next round, also when the room has not heard of it', async () => {
    const { gameFlow } = await openGame(ROUND)
    await answer([1, 'Take On Me'])
    FakeWebSocket.last.drop()
    await gameFlow.nextRound()
    await flushPromises()
    expect(listed()).toEqual([])
    await gameFlow.showAnswer()
    await flushPromises()
    expect(scored()).toEqual([])
  })

  it('go with the round once the room is in the next one', async () => {
    const { gameFlow } = await openGame(ROUND)
    await answer([1, 'Take On Me'])
    await gameFlow.nextRound()
    await flushPromises()
    // The snapshot comes before the empty list.
    FakeWebSocket.last.receive({
      type: 'room',
      data: makeRoom({
        ...roomOf(),
        game: announced().at(-1)!,
      }),
    })
    await flushPromises()
    expect(listed()).toEqual([])
    expect(useRoomStore().answers).toEqual([])
  })

  it('are not in a local game', async () => {
    const { gameFlow } = await openGame(id => `/game/${id}/round`)
    await gameFlow.showAnswer()
    await flushPromises()
    expect(scored()).toBeUndefined()
  })
})

describe('taking a round over', () => {
  const LOCAL = (id: string) => `/game/${id}/round`

  it.each([
    {
      path: ROUND,
      where: 'the room',
      answersOnDevices: true,
      canTakeOver: false,
    },
    {
      path: ROUND,
      where: 'the room',
      answersOnDevices: false,
      canTakeOver: true,
    },
    {
      path: ROUND,
      where: 'the room',
      answersOnDevices: undefined,
      canTakeOver: true,
    },
    {
      path: LOCAL,
      where: 'a local game',
      answersOnDevices: undefined,
      canTakeOver: true,
    },
    {
      path: LOCAL,
      where: 'a local game',
      answersOnDevices: true,
      canTakeOver: true,
    },
  ])('is $canTakeOver in $where with answers on devices $answersOnDevices', async ({ path, answersOnDevices, canTakeOver }) => {
    await openGame(path, { gameMode: 'random', answersOnDevices })
    expect(pageButton('Show answer')).toBeDefined()
    expect(pageButton('Take over') !== undefined).toBe(canTakeOver)
    expect(wrapper!.findComponent(TakeOverModal).exists()).toBe(canTakeOver)
  })
})

describe('teams of the room', () => {
  const ADDED = { id: 'green', name: 'Green' }

  async function openLeaderboard() {
    const opened = await openGame(ROUND)
    await opened.gameFlow.showAnswer()
    await opened.gameFlow.submitScores(new Map())
    await opened.gameFlow.showLeaderboard()
    await flushPromises()
    return opened
  }

  it('join the game under way, once', async () => {
    await openGame(ROUND)
    FakeWebSocket.last.receive({
      type: 'room',
      data: makeRoom(roomOf([ADDED])),
    })
    await flushPromises()
    FakeWebSocket.last.receive({
      type: 'room',
      data: makeRoom(roomOf()),
    })
    await flushPromises()
    expect(useCurrentGameStore().game!.teams.map(team => team.name)).toEqual(['Red', 'Blue', 'Green'])
    expect(useCurrentGameStore().game!.teams[2].id).toBe('green')
  })

  it('are created in the room, and the game waits for them', async () => {
    await openLeaderboard()
    wrapper!.findComponent(AddTeamInline).vm.$emit('add', ' Green ')
    await flushPromises()
    expect(FakeWebSocket.last.sent.at(-1)).toEqual({
      type: 'createTeam',
      data: { name: 'Green' },
    })
    expect(useCurrentGameStore().game!.teams).toHaveLength(2)
  })

  it('are refused out loud when the name is taken or too long', async () => {
    const reported = vi.spyOn(toast, 'error')
    await openLeaderboard()
    wrapper!.findComponent(AddTeamInline).vm.$emit('add', 'a'.repeat(51))
    expect(reported).toHaveBeenLastCalledWith('Team name must contain at most 50 characters')

    wrapper!.findComponent(AddTeamInline).vm.$emit('add', 'Red')
    FakeWebSocket.last.receive({
      type: 'error',
      data: { code: 'nameTaken', message: 'Taken' },
    })
    await flushPromises()
    expect(reported).toHaveBeenLastCalledWith('"Red" is already taken in this room')
  })
})

describe('leaving a game in a room', () => {
  async function openQuitDialog() {
    const opened = await openGame(ROUND)
    await wrapper!.findAll('.border-b button').at(-1)!.trigger('click')
    await flushPromises()
    return opened
  }

  it('early leads to its result, and from there to the setup of the room', async () => {
    const { router, id } = await openQuitDialog()
    await pageButton('Finish early').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(`/room/1234/game/${id}/result`))
    await vi.waitFor(() => expect(announced().at(-1)!.phase).toBe('finished'))

    await vi.waitFor(() => expect(pageButton('New game')).toBeDefined())
    await pageButton('New game').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/room/1234/setup'))
  })

  it('for a while leads home with the room open', async () => {
    const { router } = await openQuitDialog()
    await pageButton('Pause game').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
    expect(FakeWebSocket.last.sent.map(message => message.type)).not.toContain('closeRoom')
  })

  it('for good ends the game and closes the room', async () => {
    const { router, id } = await openQuitDialog()
    await pageButton('Quit').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
    expect(FakeWebSocket.last.sent.at(-1)).toEqual({ type: 'closeRoom' })
    expect((await db.localGames.get(id))!.status).toBe('finished')
  })
})
