import type { LocalGame } from '@/db/schemas'
import type { Room } from '@/types'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'vue-sonner'
import { gameRepository } from '@/repositories'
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
vi.mock('@/pages/game/round/LocalRoundView.vue', () => ({
  default: { template: '<div />' },
}))
vi.mock('@/pages/game/result/LocalResultView.vue', () => ({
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
async function openRoom(path: string, isHost: boolean, room?: Partial<Room>) {
  const opening = router.push(path)
  await vi.waitFor(() => expect(FakeWebSocket.sockets).toHaveLength(1))
  FakeWebSocket.last.join({ isHost }, room)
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

describe('the page of the host', () => {
  const SETUP = '/room/1234/setup'
  const ROUND = '/room/1234/game/g/round'
  const RESULT = '/room/1234/game/g/result'

  function announced(phase: 'playing' | 'finished'): Partial<Room> {
    return {
      game: {
        gameId: 'g',
        roundNumber: 1,
        maxRounds: null,
        phase,
        acceptsAnswers: true,
        currentTeamId: null,
        combination: null,
        standings: null,
        track: null,
      },
    }
  }

  function saveGame(game: Partial<LocalGame> | undefined) {
    vi.spyOn(gameRepository, 'get').mockImplementation(async id => id === 'g'
      ? game as LocalGame
      : undefined)
  }

  it.each([
    { path: SETUP, saved: 'playing', page: ROUND },
    { path: '/room/1234', saved: 'playing', page: ROUND },
    { path: RESULT, saved: 'playing', page: ROUND },
    { path: '/room/1234/game/other/round', saved: 'playing', page: ROUND },
    { path: SETUP, saved: 'finished', page: RESULT },
    { path: ROUND, saved: 'finished', page: RESULT },
  ] as const)('is $page from $path when the room has a game under way, here $saved', async ({ path, saved, page }) => {
    saveGame({ status: saved, roomId: '1234' })
    await openRoom(path, true, announced('playing'))
    expect(router.currentRoute.value.path).toBe(page)
    expect(FakeWebSocket.last.sent).toEqual([])
  })

  it('is the setup, and the game is called off, when this browser does not have it', async () => {
    saveGame(undefined)
    await openRoom(ROUND, true, announced('playing'))
    expect(router.currentRoute.value.path).toBe(SETUP)
    expect(FakeWebSocket.last.sent[0]).toEqual({ type: 'publishGame', data: null })
  })

  it.each([
    {
      path: SETUP,
      saved: { status: 'finished', roomId: '1234' },
      page: SETUP,
    },
    {
      path: ROUND,
      saved: { status: 'playing', roomId: '1234' },
      page: ROUND,
    },
    {
      path: ROUND,
      saved: { status: 'finished', roomId: '1234' },
      page: SETUP,
    },
    {
      path: RESULT,
      saved: { status: 'finished', roomId: '1234' },
      page: RESULT,
    },
    {
      path: RESULT,
      saved: { status: 'playing', roomId: '1234' },
      page: SETUP,
    },
    {
      path: ROUND,
      saved: { status: 'playing', roomId: '5678' },
      page: SETUP,
    },
    {
      path: ROUND,
      saved: { status: 'playing' },
      page: SETUP,
    },
    { path: ROUND, saved: undefined, page: SETUP },
  ] as const)('is $page from $path when the game of the room is over, with $saved', async ({ path, saved, page }) => {
    saveGame(saved)
    await openRoom(path, true, announced('finished'))
    expect(router.currentRoute.value.path).toBe(page)
  })

  it.each([
    { code: 1006, message: 'Couldn\'t connect to the room server', hostedRoomId: '1234' },
    { code: 4000, message: 'The room has been closed', hostedRoomId: undefined },
    { code: 4004, message: 'No room with such id', hostedRoomId: undefined },
  ])('is the round of a local game when the room refuses with $code', async ({ code, message, hostedRoomId }) => {
    const reported = vi.spyOn(toast, 'error')
    saveGame({ status: 'playing', roomId: '1234' })
    await openRoom(ROUND, true)
    await router.push('/')

    const opening = router.push(ROUND)
    await vi.waitFor(() => expect(FakeWebSocket.sockets).toHaveLength(2))
    FakeWebSocket.last.drop(code)
    await opening

    expect(router.currentRoute.value.path).toBe('/game/g/round')
    expect(reported).toHaveBeenCalledExactlyOnceWith(`${message}. The game goes on without the room.`)
    expect(useRoomStore().hostedRoomId).toBe(hostedRoomId)
  })

  it('is home when the room refuses and there is no game to go on with', async () => {
    saveGame(undefined)
    const opening = router.push(ROUND)
    await vi.waitFor(() => expect(FakeWebSocket.sockets).toHaveLength(1))
    FakeWebSocket.last.drop()
    await opening
    expect(router.currentRoute.value.name).toBe('home')
  })

  it('opens without taking the room back from another tab, until it is entered anew', async () => {
    saveGame({ status: 'playing', roomId: '1234' })
    await openRoom(ROUND, true, announced('playing'))
    FakeWebSocket.last.drop(4001)

    saveGame({ status: 'finished', roomId: '1234' })
    for (const path of [RESULT, SETUP]) {
      await router.push(path)
      expect(router.currentRoute.value.path).toBe(path)
    }
    expect(FakeWebSocket.sockets).toHaveLength(1)
    expect(useRoomStore().status).toBe('openedElsewhere')

    await router.push('/')
    void router.push(SETUP)
    await vi.waitFor(() => expect(FakeWebSocket.sockets).toHaveLength(2))
  })

  it('is never open to a player', async () => {
    saveGame({ status: 'playing', roomId: '1234' })
    await openRoom(ROUND, false, announced('playing'))
    expect(router.currentRoute.value.path).toBe('/room/1234')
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
