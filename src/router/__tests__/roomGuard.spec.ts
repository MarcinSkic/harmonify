import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'vue-sonner'
import router from '@/router'
import { FakeWebSocket, installFakeWebSocket } from '@/services/__tests__/fakeWebSocket'
import { useNavidromeStore, useRoomStore } from '@/stores'

// The guard is what is tested, so the views behind the routes are not loaded.
vi.mock('@/pages/room/layout/RoomLayout.vue', () => ({
  default: { template: '<div />' },
}))
vi.mock('@/pages/room/RoomView.vue', () => ({
  default: { template: '<div />' },
}))
vi.mock('@/pages/game/layout/LocalGameLayout.vue', () => ({
  default: { template: '<div />' },
}))
vi.mock('@/pages/game/setup/LocalSetupView.vue', () => ({
  default: { template: '<div />' },
}))
vi.mock('@/pages/home/HomeView.vue', () => ({
  default: { template: '<div />' },
}))
vi.mock('@/pages/contests/ContestsView.vue', () => ({
  default: { template: '<div />' },
}))

beforeEach(async () => {
  localStorage.clear()
  sessionStorage.clear()
  installFakeWebSocket()
  setActivePinia(createPinia())
  useNavidromeStore().status = 'connected'
  await router.push('/')
})

afterEach(() => {
  useRoomStore().disconnect()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

/** Opens a page of the room, answered by the server with `isHost`. */
async function openRoom(path: string, isHost: boolean) {
  const opening = router.push(path)
  await vi.waitFor(() => expect(FakeWebSocket.sockets).toHaveLength(1))
  FakeWebSocket.last.join({ isHost })
  await opening
}

describe('beforeRoomEnter', () => {
  it.each([
    { path: '/room/1234', isHost: false, name: 'room' },
    { path: '/room/1234/setup', isHost: false, name: 'room' },
    { path: '/room/1234', isHost: true, name: 'roomHostSetup' },
    { path: '/room/1234/setup', isHost: true, name: 'roomHostSetup' },
  ])('opens $name from $path when host is $isHost, over one connection', async ({ path, isHost, name }) => {
    await openRoom(path, isHost)
    expect(router.currentRoute.value.name).toBe(name)
    expect(router.currentRoute.value.fullPath).not.toContain('secret')
    expect(FakeWebSocket.sockets).toHaveLength(1)
  })

  it('enters the other room when only the id changes', async () => {
    await openRoom('/room/2222', false)
    const [old] = FakeWebSocket.sockets
    const jump = router.push('/room/1111')
    await vi.waitFor(() => expect(FakeWebSocket.sockets).toHaveLength(2))
    FakeWebSocket.last.join({ roomId: '1111' })
    await jump

    expect(old.readyState).toBe(3)
    expect(router.currentRoute.value.params.id).toBe('1111')
    expect(useRoomStore().roomId).toBe('1111')
  })

  it('needs Navidrome only from the host', async () => {
    useNavidromeStore().status = 'disconnected'
    await openRoom('/room/1234', false)
    expect(router.currentRoute.value.name).toBe('room')
  })

  it('sends a host without Navidrome home, with the room waiting', async () => {
    vi.spyOn(toast, 'error')
    useNavidromeStore().status = 'disconnected'
    await openRoom('/room/1234/setup', true)

    expect(router.currentRoute.value.name).toBe('home')
    expect(useNavidromeStore().connectDialogOpen).toBe(true)
    expect(useRoomStore()).toMatchObject({ status: 'idle', hostedRoomId: '1234' })
  })

  it('says why the room cannot be entered', async () => {
    const reported = vi.spyOn(toast, 'error')
    const opening = router.push('/room/1234')
    await vi.waitFor(() => expect(FakeWebSocket.sockets).toHaveLength(1))
    FakeWebSocket.last.drop(4004)
    await opening

    expect(router.currentRoute.value.name).toBe('home')
    expect(reported).toHaveBeenCalledExactlyOnceWith('No room with such id')
  })
})

describe('the connection to a room', () => {
  it('ends with leaving its page, and the way back stays', async () => {
    await openRoom('/room/1234', false)
    const socket = FakeWebSocket.last
    await router.push('/')

    expect(socket.readyState).toBe(3)
    expect(socket.sent).toEqual([])
    void useRoomStore().enter('1234')
    expect(FakeWebSocket.last.url).toContain('token=secret')
  })

  it('ends when the player goes elsewhere before getting in', async () => {
    const reported = vi.spyOn(toast, 'error')
    const opening = router.push('/room/1234')
    await vi.waitFor(() => expect(FakeWebSocket.sockets).toHaveLength(1))
    await router.push('/contests')
    await opening

    expect(router.currentRoute.value.name).toBe('contests')
    expect(useRoomStore().status).toBe('idle')
    expect(reported).not.toHaveBeenCalled()
  })
})
