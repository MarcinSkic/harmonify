import type { VueWrapper } from '@vue/test-utils'
import type { GameState, Room } from '@/types'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { toast } from 'vue-sonner'
import { LOCAL_STORAGE } from '@/consts'
import { FakeWebSocket, installFakeWebSocket, makeRoom } from '@/services/__tests__/fakeWebSocket'
import { useRoomStore } from '@/stores'
import RoomLayout from '../layout/RoomLayout.vue'
import RoomView from '../RoomView.vue'

let wrapper: VueWrapper | null = null

async function receiveRoom(room: Partial<Room>) {
  FakeWebSocket.last.receive({
    type: 'room',
    data: makeRoom(room),
  })
  await flushPromises()
}

async function openPage() {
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
        component: RoomLayout,
        children: [
          { path: '', name: 'room', component: RoomView },
        ],
      },
      {
        path: '/room/:id/setup',
        name: 'roomHostSetup',
        component: { template: '<p>Setup</p>' },
      },
    ],
  })
  void useRoomStore().enter('1234')
  FakeWebSocket.last.join()
  await router.push('/room/1234')
  wrapper = mount(RouterView, {
    attachTo: document.body,
    global: {
      plugins: [router],
    },
  })
  await receiveRoom({
    players: [
      {
        id: 'me',
        nickname: 'Fox',
        connected: true,
        teamId: null,
      },
      {
        id: 'ann',
        nickname: 'Ann',
        connected: false,
        teamId: 'red',
      },
    ],
    teams: [
      { id: 'red', name: 'Red' },
      { id: 'blue', name: 'Blue' },
    ],
  })
  return router
}

function button(name: string) {
  return wrapper!.findAll('button').find(({ element }) =>
    (element.getAttribute('aria-label') ?? element.textContent?.trim()) === name)
}

function field(label: string) {
  const { htmlFor } = wrapper!.findAll('label').find(({ element }) => element.textContent === label)!.element as HTMLLabelElement
  return wrapper!.get<HTMLInputElement>(`[id="${htmlFor}"]`)
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  installFakeWebSocket()
  setActivePinia(createPinia())
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  useRoomStore().disconnect()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('the lobby of a player', () => {
  it('shows teams with their players, viewers and who is away', async () => {
    await openPage()
    const [red, blue] = wrapper!.findAll('ul[aria-label="Teams"] > li').map(team => team.text())
    expect(red).toMatch(/Red.*Ann.*\(away\)/s)
    expect(blue).toContain('No players')
    expect(wrapper!.get('section section').text()).toMatch(/Viewers.*Fox.*\(you\)/s)
  })

  it('joins and leaves a team, changing nothing before the server does', async () => {
    await openPage()
    await button('Join Red')!.trigger('click')
    expect(FakeWebSocket.last.sent.at(-1)).toEqual({
      type: 'joinTeam',
      data: { teamId: 'red' },
    })
    expect(button('Leave Red')).toBeUndefined()

    await receiveRoom({
      players: [
        {
          id: 'me',
          nickname: 'Fox',
          connected: true,
          teamId: 'red',
        },
      ],
      teams: [
        { id: 'red', name: 'Red' },
      ],
    })
    await button('Leave Red')!.trigger('click')
    expect(FakeWebSocket.last.sent.at(-1)).toEqual({ type: 'leaveTeam' })
  })

  it('creates a team, and clears the field once it exists', async () => {
    await openPage()
    const input = field('New team')
    await input.setValue('  ')
    await button('Create')!.trigger('click')
    expect(wrapper!.get('[role="alert"]').text()).toBe('Enter a team name')
    expect(FakeWebSocket.last.sent).toEqual([])

    await input.setValue(' Green ')
    await input.trigger('keydown', { key: 'Enter' })
    expect(FakeWebSocket.last.sent).toEqual([
      {
        type: 'createTeam',
        data: { name: 'Green' },
      },
    ])
    expect(input.element.value).toBe(' Green ')

    await receiveRoom({
      teams: [
        { id: 'green', name: 'Green' },
      ],
    })
    expect(input.element.value).toBe('')
  })

  it('keeps a refused team name in the field, also after the next change in the room', async () => {
    await openPage()
    const input = field('New team')
    await input.setValue('Red')
    await button('Create')!.trigger('click')
    FakeWebSocket.last.receive({
      type: 'error',
      data: { code: 'nameTaken', message: 'Taken' },
    })
    await flushPromises()

    await receiveRoom({
      teams: [
        { id: 'red', name: 'Red' },
      ],
    })
    expect(input.element.value).toBe('Red')
    expect(wrapper!.get('[role="alert"]').text()).toBe('"Red" is already taken in this room')
  })

  it('says nothing when the saved nickname is taken, but does when the player asks for a taken one', async () => {
    localStorage.setItem(LOCAL_STORAGE.NICKNAME, 'Ann')
    setActivePinia(createPinia())
    const reported = vi.spyOn(toast, 'error')
    await openPage()
    const refuse = async () => {
      FakeWebSocket.last.receive({
        type: 'error',
        data: { code: 'nameTaken', message: 'Taken' },
      })
      await flushPromises()
    }
    await refuse()

    expect(field('Your nickname').element.value).toBe('Fox')
    expect(wrapper!.find('[role="alert"]').exists()).toBe(false)
    expect(reported).not.toHaveBeenCalled()

    await field('Your nickname').setValue('Ann')
    await wrapper!.get('form').trigger('submit')
    await refuse()
    expect(field('Your nickname').element.value).toBe('Ann')
    expect(wrapper!.get('form [role="alert"]').text()).toBe('"Ann" is already taken in this room')
  })
})

describe('the game of a player', () => {
  const GAME: GameState = {
    gameId: 'g',
    roundNumber: 3,
    maxRounds: 10,
    phase: 'pickingCategory',
    acceptsAnswers: true,
    currentTeamId: 'red',
    combination: null,
    standings: null,
    track: null,
  }
  const STANDINGS = [
    { teamId: 'red', score: 4, roundPoints: 0 },
    { teamId: 'blue', score: 12, roundPoints: 5 },
  ]
  const TRACK = {
    title: 'Song',
    artist: 'Singer',
    album: null,
    coverUrl: 'http://navidrome.test/share/img/x',
  }

  async function play(game: Partial<GameState>, teamId: string | null = 'red') {
    await receiveRoom({
      players: [
        {
          id: 'me',
          nickname: 'Fox',
          connected: true,
          teamId,
        },
      ],
      teams: [
        { id: 'red', name: 'Red' },
        { id: 'blue', name: 'Blue' },
      ],
      game: {
        ...GAME,
        ...game,
      },
    })
  }

  it('takes the place of the lobby and says whose turn it is', async () => {
    await openPage()
    await play({})
    expect(wrapper!.text()).toMatch(/Round 3\s+of 10/)
    expect(wrapper!.text()).toContain('Your team\'s turn')
    expect(wrapper!.text()).toContain('Picking a category')
    expect(wrapper!.text()).not.toContain('Waiting for the host')
    expect(wrapper!.findAll('main button')).toEqual([])

    await play({ currentTeamId: 'blue', maxRounds: null })
    expect(wrapper!.text()).toContain('Blue\'s turn')
    expect(wrapper!.text()).not.toMatch(/of 10/)
  })

  it('shows the combination while playing, and the track with the answer', async () => {
    await openPage()
    await play({
      phase: 'playing',
      combination: { name: '80s · ?', points: 15 },
    })
    expect(wrapper!.text()).toMatch(/80s · \?\s*15/)
    expect(wrapper!.text()).toContain('Listen and guess')
    expect(wrapper!.find('main img').exists()).toBe(false)

    await play({ phase: 'scoring', track: TRACK })
    expect(wrapper!.text()).toContain('Song')
    expect(wrapper!.text()).toContain('Singer')
    expect(wrapper!.get('main img').attributes('src')).toBe(TRACK.coverUrl)

    await wrapper!.get('main img').trigger('error')
    expect(wrapper!.find('main img').exists()).toBe(false)
  })

  it('ranks the teams between rounds, unless the host hides the scores', async () => {
    await openPage()
    await play({ phase: 'leaderboard', track: TRACK, standings: STANDINGS })
    expect(wrapper!.findAll('ol > li').map(team => team.text().replaceAll(/\s+/g, ' ')))
      .toEqual([
        expect.stringMatching(/Blue ?12 ?\+5 this round/),
        expect.stringMatching(/Red ?4 ?0 this round/),
      ])

    await play({ phase: 'leaderboard', track: TRACK })
    expect(wrapper!.find('ol').exists()).toBe(false)
    expect(wrapper!.text()).toContain('The host keeps the scores hidden')
  })

  it('ends with the final ranking over the lobby', async () => {
    await openPage()
    await play({ phase: 'finished', currentTeamId: null, standings: STANDINGS })
    expect(wrapper!.text()).toMatch(/Game finished.*Blue.*Red.*Waiting for the host/s)
    expect(wrapper!.text()).not.toContain('this round')
    expect(button('Leave Red')).toBeDefined()
  })

  it('lets a viewer join a team and change the nickname, but not create a team', async () => {
    await openPage()
    await play({ phase: 'playing' }, null)
    expect(field('Your nickname').element.value).toBe('Fox')
    expect(button('Create')).toBeUndefined()

    await button('Join Blue')!.trigger('click')
    expect(FakeWebSocket.last.sent.at(-1)).toEqual({
      type: 'joinTeam',
      data: { teamId: 'blue' },
    })
  })
})

describe('the answer of a player', () => {
  const LOCKED = 'Your team has answered'

  async function play({ teamId = 'red', phase = 'playing', roundNumber = 1, answered = [], others = [], acceptsAnswers = true }: {
    teamId?: string | null
    phase?: GameState['phase']
    roundNumber?: number
    answered?: string[]
    others?: Room['players']
    acceptsAnswers?: boolean
  } = {}) {
    await receiveRoom({
      players: [
        {
          id: 'me',
          nickname: 'Fox',
          connected: true,
          teamId,
        },
        ...others,
      ],
      teams: [
        { id: 'red', name: 'Red' },
        { id: 'blue', name: 'Blue' },
      ],
      game: {
        gameId: 'g',
        roundNumber,
        maxRounds: null,
        phase,
        acceptsAnswers,
        currentTeamId: 'red',
        combination: null,
        standings: null,
        track: null,
      },
      answeredTeamIds: answered,
    })
  }

  async function openRound() {
    await openPage()
    await play()
    FakeWebSocket.last.sent = []
  }

  function hasField() {
    return wrapper!.findAll('label').some(label => label.text() === 'Your answer')
  }

  async function send(text: string) {
    await field('Your answer').setValue(text)
    await wrapper!.get('form').trigger('submit')
  }

  async function refuse(code: 'alreadyAnswered' | 'answerClosed') {
    FakeWebSocket.last.receive({
      type: 'error',
      data: { code, message: code },
    })
    await flushPromises()
  }

  const isDisabled = () => button('Send')!.attributes('disabled') !== undefined

  it('has a field only while playing, and only in a team', async () => {
    await openPage()
    for (const phase of [
      'pickingCategory',
      'scoring',
      'leaderboard',
      'finished',
    ] as const) {
      await play({ phase })
      expect(hasField()).toBe(false)
    }
    await play({ teamId: null })
    expect(hasField()).toBe(false)
    await play()
    expect(hasField()).toBe(true)
    expect(document.activeElement).toBe(document.body)
  })

  it('is given aloud when the game does not take it from devices', async () => {
    await openPage()
    await play({ acceptsAnswers: false })
    expect(hasField()).toBe(false)
    expect(button('Send')).toBeUndefined()
    expect(wrapper!.text()).toContain('Your team\'s turn')
  })

  it('is taken only once the server says so', async () => {
    await openRound()
    expect(isDisabled()).toBe(true)
    await send('  Take On Me ')
    expect(FakeWebSocket.last.sent).toEqual([
      {
        type: 'answer',
        data: { gameId: 'g', roundNumber: 1, text: 'Take On Me' },
      },
    ])
    expect(field('Your answer').element.value).toBe('  Take On Me ')
    expect(isDisabled()).toBe(true)
    await wrapper!.get('form').trigger('submit')
    expect(FakeWebSocket.last.sent).toHaveLength(1)

    await play({
      answered: ['blue'],
    })
    expect(isDisabled()).toBe(true)
    await play({
      answered: ['blue', 'red'],
    })
    expect(hasField()).toBe(false)
    expect(wrapper!.text()).toMatch(new RegExp(`${LOCKED}.*Take On Me`, 's'))
  })

  it('of a teammate locks the field, and what was being typed is not shown as sent', async () => {
    await openRound()
    await field('Your answer').setValue('Take')
    await play({
      answered: ['red'],
    })
    expect(hasField()).toBe(false)
    expect(wrapper!.text()).toContain(LOCKED)
    expect(wrapper!.text()).not.toContain('Take')
  })

  it('that loses the race with a teammate is not an error, nor shown as sent', async () => {
    const reported = vi.spyOn(toast, 'error')
    await openRound()
    await send('Take On Me')
    await play({
      answered: ['red'],
    })
    await refuse('alreadyAnswered')
    expect(reported).not.toHaveBeenCalled()
    expect(wrapper!.text()).toContain(LOCKED)
    expect(wrapper!.text()).not.toContain('Take On Me')
  })

  it('that comes too late is reported, and can be sent again', async () => {
    const reported = vi.spyOn(toast, 'error')
    await openRound()
    await send('Take On Me')
    await refuse('answerClosed')
    expect(reported).toHaveBeenCalledExactlyOnceWith('answerClosed')
    expect(field('Your answer').element.value).toBe('Take On Me')
    expect(isDisabled()).toBe(false)
  })

  it('waits for the connection with its text kept', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout'],
    })
    await openRound()
    await send('Take On Me')
    FakeWebSocket.last.drop()
    await flushPromises()
    expect(isDisabled()).toBe(true)
    expect(field('Your answer').element.value).toBe('Take On Me')

    vi.advanceTimersByTime(500)
    vi.useRealTimers()
    FakeWebSocket.last.join()
    await play()
    expect(field('Your answer').element.value).toBe('Take On Me')
    expect(isDisabled()).toBe(false)
  })

  it('stays shown after a reconnect', async () => {
    await openRound()
    await send('Take On Me')
    await play({
      answered: ['red'],
    })
    FakeWebSocket.last.drop()
    await flushPromises()
    expect(wrapper!.text()).toContain('Take On Me')
  })

  it('keeps its text and focus while the room changes, and starts empty in a new round', async () => {
    await openRound()
    const { element } = field('Your answer')
    element.focus()
    await field('Your answer').setValue('Take')
    await play({
      answered: ['blue'],
      others: [
        {
          id: 'bob',
          nickname: 'Bob',
          connected: true,
          teamId: 'blue',
        },
      ],
    })
    expect(field('Your answer').element).toBe(element)
    expect(document.activeElement).toBe(element)
    expect(element.value).toBe('Take')

    await play({ roundNumber: 2 })
    expect(field('Your answer').element.value).toBe('')
  })

  it('needs some text, at most 200 characters', async () => {
    await openRound()
    await field('Your answer').setValue('   ')
    expect(isDisabled()).toBe(true)
    await wrapper!.get('form').trigger('submit')
    expect(FakeWebSocket.last.sent).toEqual([])
    expect(field('Your answer').attributes('maxlength')).toBe('200')
  })
})

describe('the connection of a player', () => {
  it('says when the host or the player is cut off', async () => {
    await openPage()
    const status = wrapper!.get('[role="status"]')
    expect(status.text()).toBe('')

    await receiveRoom({
      hostConnected: false,
      teams: [
        { id: 'red', name: 'Red' },
      ],
    })
    expect(status.text()).toContain('The host is disconnected')

    FakeWebSocket.last.drop()
    await flushPromises()
    expect(status.text()).toBe('Reconnecting…')
    expect(button('Join Red')!.attributes('disabled')).toBeDefined()
  })

  it('stays on the page when the room was opened in another tab', async () => {
    const router = await openPage()
    FakeWebSocket.last.drop(4001)
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('room')
    expect(wrapper!.get('[role="status"]').text()).toContain('open in another tab')
  })

  it('leads home when the room is closed', async () => {
    const reported = vi.spyOn(toast, 'error')
    const router = await openPage()
    FakeWebSocket.last.drop(4000)
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
    expect(reported).toHaveBeenCalledExactlyOnceWith('The room has been closed')
  })

  it('leads to the setup when the server says this is the host', async () => {
    const router = await openPage()
    FakeWebSocket.last.join({ isHost: true })
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('roomHostSetup'))
  })

  it('reports a refusal', async () => {
    const reported = vi.spyOn(toast, 'error')
    await openPage()
    FakeWebSocket.last.receive({
      type: 'error',
      data: { code: 'teamNotFound', message: 'No such team' },
    })
    await flushPromises()
    expect(reported).toHaveBeenCalledExactlyOnceWith('No such team')
  })

  it('leaves the room with X', async () => {
    const router = await openPage()
    const socket = FakeWebSocket.last
    await button('Leave the room')!.trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
    expect(socket.sent).toEqual([
      { type: 'leave' },
    ])
  })
})
