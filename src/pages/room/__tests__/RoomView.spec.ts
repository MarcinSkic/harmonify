import type { VueWrapper } from '@vue/test-utils'
import type { Room } from '@/types'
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
