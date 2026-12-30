import type { VueWrapper } from '@vue/test-utils'
import type { Room } from '@/types'
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { db } from '@/db'
import { FakeWebSocket, installFakeWebSocket, makeRoom } from '@/services/__tests__/fakeWebSocket'
import { setSession } from '@/services/navidrome'
import { useMusicPlayerStore, useRoomStore } from '@/stores'
import LocalGameLayout from '../../layout/LocalGameLayout.vue'
import { SESSION } from '../../stores/__tests__/gameFixtures'
import NavidromeGameSourcePicker from '../components/NavidromeGameSourcePicker.vue'
import RoomTeamPanel from '../components/RoomTeamPanel.vue'
import TeamManager from '../components/TeamManager.vue'
import LocalSetupView from '../LocalSetupView.vue'

vi.mock('@/services', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services')>()
  return {
    ...actual,
    NavidromeGameSourceService: {
      ...actual.NavidromeGameSourceService,
      materializePool: async () => ({
        tracks: [
          {
            id: 'a',
            overlayKey: 'a',
            title: 'a',
            playbackRange: null,
            fields: {},
          },
        ],
        tagsError: null,
      }),
    },
  }
})

let wrapper: VueWrapper | null = null

/** As the host of room 1234, also when the page is that of a local game. */
async function openSetup(path: string, room: Partial<Room> = {}) {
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
        name: 'room',
        component: { template: '<p>Player</p>' },
      },
      {
        path: '/room/:id',
        component: LocalGameLayout,
        props: { inRoom: true },
        children: [
          {
            path: 'setup',
            name: 'roomHostSetup',
            component: LocalSetupView,
            props: { inRoom: true },
          },
          {
            path: 'game/:gameId/round',
            name: 'roomHostRound',
            component: { template: '<p>Round</p>' },
          },
        ],
      },
      {
        path: '/game',
        component: LocalGameLayout,
        children: [
          { path: 'setup', name: 'gameSetup', component: LocalSetupView },
        ],
      },
    ],
  })
  void useRoomStore().enter('1234')
  FakeWebSocket.last.join({ isHost: true })
  FakeWebSocket.last.receive({
    type: 'room',
    data: makeRoom(room),
  })
  await router.push(path)
  wrapper = mount(RouterView, {
    attachTo: document.body,
    global: {
      plugins: [router],
      stubs: {
        PreviewPlayer: true,
        SettingsButton: true,
        NavidromeGameSourcePicker: true,
        GameSettingsForm: true,
      },
    },
  })
  await flushPromises()
  return router
}

const ROOM: Partial<Room> = {
  players: [
    {
      id: 'ann',
      nickname: 'Ann',
      connected: true,
      teamId: 'red',
    },
  ],
  teams: [
    { id: 'red', name: 'Red' },
  ],
}

function dialogButton(text: string) {
  return new DOMWrapper(document.body).findAll('[role="alertdialog"] button').find(button => button.text() === text)
}

beforeEach(async () => {
  await db.localGames.clear()
  setSession(SESSION)
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('innerWidth', 1920)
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

describe('the setup in a room', () => {
  it('shows the teams of the room, without which it cannot start a game', async () => {
    await openSetup('/room/1234/setup', ROOM)
    expect(wrapper!.text()).toContain('Room 1234')
    expect(wrapper!.findComponent(TeamManager).exists()).toBe(false)
    expect(wrapper!.findComponent(RoomTeamPanel).text()).toMatch(/Red.*Ann/s)

    const play = wrapper!.get('button[type="submit"]')
    useMusicPlayerStore().player = {} as never
    wrapper!.findComponent(NavidromeGameSourcePicker).vm.$emit('update:selected', [
      { type: 'album', id: 'album', name: 'Album' },
    ])
    await vi.waitFor(() => expect(play.text()).toBe('Play!'), { timeout: 3000 })

    FakeWebSocket.last.receive({
      type: 'room',
      data: makeRoom(),
    })
    await flushPromises()
    expect(play.text()).toBe('Add a team')
    expect(play.attributes('disabled')).toBeDefined()
  })

  it('starts a game of the teams of the room, which players hear of only from the round', async () => {
    vi.spyOn(useMusicPlayerStore(), 'turnOn').mockResolvedValue()
    const router = await openSetup('/room/1234/setup', ROOM)
    useMusicPlayerStore().player = {} as never
    wrapper!.findComponent(NavidromeGameSourcePicker).vm.$emit('update:selected', [
      { type: 'album', id: 'album', name: 'Album' },
    ])
    await vi.waitFor(() => expect(wrapper!.get('button[type="submit"]').text()).toBe('Play!'), { timeout: 3000 })
    await wrapper!.get('form').trigger('submit')

    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('roomHostRound'))
    const [game] = await db.localGames.toArray()
    expect(router.currentRoute.value.params).toEqual({ id: '1234', gameId: game.id })
    expect(game).toMatchObject({
      roomId: '1234',
      currentRound: 1,
      settings: { answersOnDevices: true },
      teams: [
        { id: 'red', name: 'Red' },
      ],
    })
    expect(FakeWebSocket.last.sent).toEqual([])
  })

  it('creates and removes teams', async () => {
    await openSetup('/room/1234/setup', ROOM)
    await wrapper!.get('input[placeholder="Team name"]').setValue('Blue')
    await wrapper!.get('input[placeholder="Team name"]').trigger('keydown', { key: 'Enter' })
    await wrapper!.get('button[aria-label="Remove Red"]').trigger('click')

    expect(FakeWebSocket.last.sent).toEqual([
      {
        type: 'createTeam',
        data: { name: 'Blue' },
      },
      {
        type: 'removeTeam',
        data: { teamId: 'red' },
      },
    ])
  })

  it('closes an empty room at once', async () => {
    const router = await openSetup('/room/1234/setup')
    const socket = FakeWebSocket.last
    await wrapper!.get('button[aria-label="Close the room"]').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
    expect(socket.sent).toEqual([
      { type: 'closeRoom' },
    ])
    expect(useRoomStore().hostedRoomId).toBeUndefined()
  })

  it('asks before closing a room with players', async () => {
    const router = await openSetup('/room/1234/setup', ROOM)
    const socket = FakeWebSocket.last
    await wrapper!.get('button[aria-label="Close the room"]').trigger('click')
    await flushPromises()
    expect(socket.sent).toEqual([])

    await dialogButton('Close room')!.trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
    expect(socket.sent).toEqual([
      { type: 'closeRoom' },
    ])
  })

  it('leads to the page of the player when the server no longer knows the host', async () => {
    const router = await openSetup('/room/1234/setup')
    FakeWebSocket.last.join({ playerId: 'new', isHost: false })
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('room'))
  })
})

it('of a local game has teams of its own, even with a room connected', async () => {
  await openSetup('/game/setup', ROOM)
  expect(wrapper!.text()).toContain('Local Game')
  expect(wrapper!.findComponent(TeamManager).exists()).toBe(true)
  expect(wrapper!.findComponent(RoomTeamPanel).exists()).toBe(false)
  expect(wrapper!.find('[role="status"]').exists()).toBe(false)
  expect(wrapper!.get('button[type="submit"]').text()).toBe('Connecting...')
})
