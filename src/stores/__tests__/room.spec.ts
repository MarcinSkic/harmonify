import type { RoomPlayer } from '@/types'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { LOCAL_STORAGE } from '@/consts'
import { FakeWebSocket, installFakeWebSocket, makeRoom, SERVER_URL } from '@/services/__tests__/fakeWebSocket'
import { useRoomStore } from '@/stores'

function me(nickname: string, teamId: string | null = null): RoomPlayer {
  return {
    id: 'me',
    nickname,
    teamId,
    connected: true,
  }
}

/** The same tab after a reload: only the storage is left. */
function reload() {
  useRoomStore().disconnect()
  setActivePinia(createPinia())
  return useRoomStore()
}

async function enter(joined: Parameters<FakeWebSocket['join']>[0] = {}) {
  const roomStore = useRoomStore()
  const result = roomStore.enter('1234')
  FakeWebSocket.last.join(joined)
  expect(await result).toBe('joined')
  return roomStore
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  sessionStorage.clear()
  installFakeWebSocket()
  setActivePinia(createPinia())
})

afterEach(() => {
  useRoomStore().disconnect()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('entering', () => {
  it('takes the room from the snapshots alone', async () => {
    const roomStore = await enter()
    expect(roomStore.room?.players).toEqual([])

    FakeWebSocket.last.receive({
      type: 'room',
      data: makeRoom({
        players: [
          me('Fox'),
        ],
      }),
    })
    expect(roomStore.self?.nickname).toBe('Fox')

    roomStore.createTeam('Red')
    expect(roomStore.room?.teams).toEqual([])
    FakeWebSocket.last.receive({
      type: 'room',
      data: makeRoom({
        teams: [
          { id: 't', name: 'Red' },
        ],
      }),
    })
    expect(roomStore.room?.teams).toHaveLength(1)
  })

  it.each([
    [4004, 'notFound'],
    [1006, 'unreachable'],
  ])('that ends with %i says %s and leaves nothing open', async (code, reason) => {
    const roomStore = useRoomStore()
    const result = roomStore.enter('1234')
    FakeWebSocket.last.drop(code)

    expect(await result).toBe(reason)
    expect(roomStore.status).toBe('idle')
    expect(roomStore.closeReason).toBeNull()
  })

  it('the same room twice uses one connection, another room replaces it', async () => {
    const roomStore = useRoomStore()
    const first = roomStore.enter('1234')
    const second = roomStore.enter('1234')
    expect(FakeWebSocket.sockets).toHaveLength(1)

    const other = roomStore.enter('5678')
    expect(await first).toBe('superseded')
    expect(await second).toBe('superseded')
    FakeWebSocket.last.join({ roomId: '5678' })
    expect(await other).toBe('joined')
    expect(roomStore.roomId).toBe('5678')
  })
})

it('is in the room only once its state is known', async () => {
  const roomStore = useRoomStore()
  const settled = vi.fn()
  void roomStore.enter('1234').then(settled)
  FakeWebSocket.last.receive({
    type: 'joined',
    data: {
      roomId: '1234',
      playerId: 'me',
      token: 'secret',
      isHost: false,
    },
  })
  await flushPromises()
  expect(settled).not.toHaveBeenCalled()

  FakeWebSocket.last.receive({
    type: 'room',
    data: makeRoom(),
  })
  await flushPromises()
  expect(settled).toHaveBeenCalledExactlyOnceWith('joined')
})

describe('coming back', () => {
  it('uses the token of that room, and keeps the host apart from the player', async () => {
    const creating = useRoomStore().create()
    FakeWebSocket.last.join({ isHost: true, token: 'host-token' })
    await creating
    await nextTick()

    const roomStore = reload()
    expect(roomStore.hostedRoomId).toBe('1234')
    void roomStore.enter('5678')
    expect(FakeWebSocket.last.url).toBe(`${SERVER_URL}/game/5678`)
    void roomStore.enter('1234')
    expect(FakeWebSocket.last.url).toBe(`${SERVER_URL}/game/1234?token=host-token`)
  })

  it('replaces the identity the server no longer knows', async () => {
    const roomStore = await enter({ isHost: true })
    FakeWebSocket.last.drop()
    expect(roomStore.status).toBe('reconnecting')
    vi.advanceTimersByTime(500)
    FakeWebSocket.last.join({ playerId: 'new', token: 'new-token', isHost: false })

    expect(roomStore).toMatchObject({ role: 'player', playerId: 'new', status: 'connected' })
    expect(roomStore.hostedRoomId).toBeUndefined()
    await nextTick()
    void reload().enter('1234')
    expect(FakeWebSocket.last.url).toContain('token=new-token')
  })

  it.each([
    [4000, 'roomClosed'],
    [4004, 'notFound'],
  ])('is over when the room is gone (%i)', async (code, reason) => {
    const roomStore = await enter({ isHost: true })
    FakeWebSocket.last.drop(code)
    expect(roomStore.closeReason).toBe(reason)
    expect(roomStore.hostedRoomId).toBeUndefined()
  })

  it('stays possible after the room was opened in another tab', async () => {
    const roomStore = await enter({ isHost: true })
    FakeWebSocket.last.drop(4001)
    expect(roomStore).toMatchObject({ status: 'openedElsewhere', closeReason: null, hostedRoomId: '1234' })

    void roomStore.enter('1234')
    expect(FakeWebSocket.sockets).toHaveLength(2)
  })

  it('ignores a broken entry in the storage', () => {
    sessionStorage.setItem('room_sessions', '{"1234":{"token":5}}')
    setActivePinia(createPinia())
    void useRoomStore().enter('1234')
    expect(FakeWebSocket.last.url).toBe(`${SERVER_URL}/game/1234`)
  })
})

describe('leaving', () => {
  it('tells the server and forgets the player', async () => {
    const roomStore = await enter()
    const socket = FakeWebSocket.last
    expect(roomStore.leave()).toBe(true)
    expect(socket.sent).toEqual([
      { type: 'leave' },
    ])
    expect(roomStore.status).toBe('idle')

    void roomStore.enter('1234')
    expect(FakeWebSocket.last.url).toBe(`${SERVER_URL}/game/1234`)
  })

  it('without a connection keeps the way back', async () => {
    const roomStore = await enter({ isHost: true })
    FakeWebSocket.last.drop()
    expect(roomStore.closeRoom()).toBe(false)
    expect(roomStore.hostedRoomId).toBe('1234')
  })
})

describe('nickname', () => {
  it('saved earlier is sent by a new player, but not by the host nor by one coming back', async () => {
    localStorage.setItem(LOCAL_STORAGE.NICKNAME, 'Ann')
    await enter()
    expect(FakeWebSocket.last.sent).toEqual([
      {
        type: 'changeName',
        data: { nickname: 'Ann' },
      },
    ])
    await nextTick()

    reload()
    await enter()
    expect(FakeWebSocket.last.sent).toEqual([])

    useRoomStore().leave()
    await enter({ isHost: true })
    expect(FakeWebSocket.last.sent).toEqual([])
  })

  /** A new player whose saved nickname, "Ann", has just been sent. */
  async function enterWithSavedNickname() {
    localStorage.setItem(LOCAL_STORAGE.NICKNAME, 'Ann')
    return enter()
  }

  const refusal = {
    type: 'error',
    data: { code: 'nameTaken', message: 'Taken' },
  } as const

  it('sent on its own is refused in silence, and stays saved', async () => {
    const roomStore = await enterWithSavedNickname()
    FakeWebSocket.last.receive(refusal)
    await nextTick()

    expect(roomStore).toMatchObject({ nicknameError: '', teamNameError: '', serverError: null })
    expect(localStorage.getItem(LOCAL_STORAGE.NICKNAME)).toBe('Ann')

    // The player asks for the same one, and this time wants to know.
    roomStore.changeNickname('Ann')
    FakeWebSocket.last.receive(refusal)
    expect(roomStore.nicknameError).toBe('"Ann" is already taken in this room')
  })

  it('typed in before the saved one was answered gets its own answer', async () => {
    const roomStore = await enterWithSavedNickname()
    roomStore.changeNickname('Bob')

    FakeWebSocket.last.receive(refusal)
    expect(roomStore.nicknameError).toBe('')
    FakeWebSocket.last.receive(refusal)
    expect(roomStore.nicknameError).toBe('"Bob" is already taken in this room')
  })

  it('typed in after the saved one was taken over shows its refusal', async () => {
    const roomStore = await enterWithSavedNickname()
    FakeWebSocket.last.receive({
      type: 'room',
      data: makeRoom({
        players: [
          me('Ann'),
        ],
      }),
    })
    roomStore.changeNickname('Bob')
    FakeWebSocket.last.receive(refusal)
    expect(roomStore.nicknameError).toBe('"Bob" is already taken in this room')
  })

  it('typed in after a reconnect is not taken for the saved one, whose answer was lost', async () => {
    const roomStore = await enterWithSavedNickname()
    FakeWebSocket.last.drop()
    vi.advanceTimersByTime(500)
    FakeWebSocket.last.join()
    roomStore.changeNickname('Bob')
    FakeWebSocket.last.receive(refusal)
    expect(roomStore.nicknameError).toBe('"Bob" is already taken in this room')
  })

  it('is saved once the server takes it, and not when the server made it up', async () => {
    const roomStore = await enter()
    FakeWebSocket.last.receive({
      type: 'room',
      data: makeRoom({
        players: [
          me('Fox'),
        ],
      }),
    })
    await nextTick()
    expect(localStorage.getItem(LOCAL_STORAGE.NICKNAME)).toBeNull()

    roomStore.changeNickname('Bob')
    FakeWebSocket.last.receive({
      type: 'room',
      data: makeRoom({
        players: [
          me('Bob'),
        ],
      }),
    })
    await nextTick()
    expect(localStorage.getItem(LOCAL_STORAGE.NICKNAME)).toBe('Bob')
  })
})

describe('refusals', () => {
  it('of a taken name go to the field that asked for it', async () => {
    const roomStore = await enter()
    const refusal = {
      type: 'error',
      data: { code: 'nameTaken', message: 'Taken' },
    } as const

    roomStore.changeNickname('Ann')
    FakeWebSocket.last.receive(refusal)
    expect(roomStore.nicknameError).toBe('"Ann" is already taken in this room')
    expect(roomStore.teamNameError).toBe('')

    roomStore.createTeam('Red')
    FakeWebSocket.last.receive(refusal)
    expect(roomStore.teamNameError).toBe('"Red" is already taken in this room')
    expect(roomStore.serverError).toBeNull()

    roomStore.changeNickname('Bob')
    expect(roomStore.nicknameError).toBe('')
  })

  it('of anything else are kept for the page', async () => {
    const roomStore = await enter()
    FakeWebSocket.last.receive({
      type: 'error',
      data: { code: 'teamLocked', message: 'Too late' },
    })
    expect(roomStore.serverError?.message).toBe('Too late')
  })
})
