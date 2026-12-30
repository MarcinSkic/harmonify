import type { VueWrapper } from '@vue/test-utils'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeWebSocket, installFakeWebSocket, makeRoom } from '@/services/__tests__/fakeWebSocket'

vi.mock('@/pages/home/HomeView.vue', () => ({
  default: { template: '<p>Home</p>' },
}))
// The parts of the setup that load their data from elsewhere.
vi.mock('@/pages/game/setup/components/NavidromeGameSourcePicker.vue', () => ({
  default: { template: '<div />' },
}))
vi.mock('@/pages/game/setup/components/GameSettingsForm.vue', () => ({
  default: { template: '<div />' },
}))
vi.mock('@/pages/game/round/LocalRoundView.vue', () => ({
  default: { template: '<p>Round</p>' },
}))
vi.mock('@/components/playback/PreviewPlayer.vue', () => ({
  default: { template: '<div />' },
}))

let wrapper: VueWrapper | null = null

/** The whole app, opened at this address. */
async function openApp(path: string) {
  window.history.replaceState(null, '', path)
  // A router of its own for each test, because the first navigation is a part of what is tested.
  vi.resetModules()
  const { default: router } = await import('@/router')
  const { default: App } = await import('../App.vue')
  const stores = await import('@/stores')
  const pinia = createPinia()
  setActivePinia(pinia)
  const navidrome = stores.useNavidromeStore(pinia)
  navidrome.status = 'connected'
  vi.spyOn(navidrome, 'verifySession').mockResolvedValue('connected')
  wrapper = mount(App, {
    attachTo: document.body,
    global: {
      plugins: [pinia, router],
      stubs: { NavidromeConnectDialog: true, Toaster: true },
    },
  })
  return {
    router,
    roomStore: stores.useRoomStore(pinia),
  }
}

/** Answers the newest connection, once there are `count` of them. */
async function letIn(count: number, roomId: string, isHost = false) {
  await vi.waitFor(() => expect(FakeWebSocket.sockets).toHaveLength(count))
  FakeWebSocket.last.join({ roomId, isHost, token: roomId })
  FakeWebSocket.last.receive({
    type: 'room',
    data: makeRoom({
      id: roomId,
      teams: [
        { id: 't', name: `Team of ${roomId}` },
      ],
    }),
  })
  await flushPromises()
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('innerWidth', 1920)
  installFakeWebSocket()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('opening a room by its address', () => {
  it('says that it is connecting until the server answers', async () => {
    await openApp('/room/1234')
    await vi.waitFor(() => expect(FakeWebSocket.sockets).toHaveLength(1))
    await flushPromises()
    expect(wrapper!.get('[role="status"]').text()).toBe('Connecting to the room…')

    await letIn(1, '1234')
    await vi.waitFor(() => expect(wrapper!.text()).toContain('Team of 1234'))
    expect(wrapper!.text()).not.toContain('Connecting')
  })
})

describe('jumping in the history', () => {
  it('from one room to another enters the other, and takes nothing typed along', async () => {
    const { router, roomStore } = await openApp('/room/2222')
    await letIn(1, '2222')
    await vi.waitFor(() => expect(wrapper!.text()).toContain('Team of 2222'))
    await wrapper!.get('input[placeholder="Team name"]').setValue('Typed')

    const jump = router.push('/room/1111')
    await letIn(2, '1111')
    await jump
    await vi.waitFor(() => expect(wrapper!.text()).toContain('Team of 1111'))
    expect(roomStore.roomId).toBe('1111')
    expect(wrapper!.get<HTMLInputElement>('input[placeholder="Team name"]').element.value).toBe('')
  })

  it('between a local setup and that of a room gives each a layout of its own', async () => {
    const { router } = await openApp('/game/setup')
    await vi.waitFor(() => expect(wrapper!.find('input[placeholder="Team 1"]').exists()).toBe(true))

    const jump = router.push('/room/1234/setup')
    await letIn(1, '1234', true)
    await jump
    await vi.waitFor(() => expect(wrapper!.text()).toContain('Team of 1234'))
    // Heard only by a layout that was set up as that of a room.
    FakeWebSocket.last.drop(4000)
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
  })

  it('keeps the layout of a local game from the setup to the round', async () => {
    const { router } = await openApp('/game/setup')
    await vi.waitFor(() => expect(wrapper!.find('form').exists()).toBe(true))
    const layout = wrapper!.get('.h-screen').element

    const { gameRepository } = await import('@/repositories')
    vi.spyOn(gameRepository, 'get').mockResolvedValue({} as never)
    await router.push('/game/saved/round')
    await vi.waitFor(() => expect(wrapper!.text()).toContain('Round'))
    expect(wrapper!.get('.h-screen').element).toBe(layout)
  })
})
