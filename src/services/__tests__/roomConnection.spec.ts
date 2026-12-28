import type { RoomConnection, RoomTarget } from '../roomConnection'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { open } from '../roomConnection'
import { FakeWebSocket, installFakeWebSocket, makeRoom, SERVER_URL } from './fakeWebSocket'

const handlers = {
  onMessage: vi.fn(),
  onReconnecting: vi.fn(),
  onClosed: vi.fn(),
}
let connection: RoomConnection

function connect(target: RoomTarget = { roomId: '1234' }) {
  connection = open(target, handlers)
  return FakeWebSocket.last
}

function setVisibility(state: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  vi.useFakeTimers()
  installFakeWebSocket()
  vi.clearAllMocks()
})

afterEach(() => {
  connection.close()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('address', () => {
  it.each<[RoomTarget, string]>([
    ['newRoom', '/create'],
    [
      { roomId: '1234' },
      '/game/1234',
    ],
    [
      { roomId: '1234', token: 'a+b' },
      '/game/1234?token=a%2Bb',
    ],
    [
      { roomId: 'a/b' },
      '/game/a%2Fb',
    ],
  ])('of %j is %s', (target, path) => {
    expect(connect(target).url).toBe(SERVER_URL + path)
  })

  it('after creating a room leads back to that room, with the newest token', () => {
    connect('newRoom').join({ isHost: true })
    FakeWebSocket.last.drop()
    vi.advanceTimersByTime(500)
    expect(FakeWebSocket.last.url).toBe(`${SERVER_URL}/game/1234?token=secret`)

    FakeWebSocket.last.join({ token: 'newer' })
    FakeWebSocket.last.drop()
    vi.advanceTimersByTime(500)
    expect(FakeWebSocket.last.url).toBe(`${SERVER_URL}/game/1234?token=newer`)
  })
})

describe('messages', () => {
  it('hands over what it can read, and goes on after what it cannot', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const socket = connect()
    socket.join()

    socket.receiveRaw('secret, not JSON')
    socket.receiveRaw('{"type":"unknown","data":{"token":"secret"}}')
    socket.receive({
      type: 'room',
      data: makeRoom(),
    })

    expect(handlers.onMessage.mock.calls.map(([message]) => message.type)).toEqual(['joined', 'room', 'room'])
    expect(handlers.onClosed).not.toHaveBeenCalled()
    expect(logged).toHaveBeenCalledTimes(2)
    expect(JSON.stringify(logged.mock.calls)).not.toContain('secret')
  })

  it('are sent only while in the room', () => {
    const socket = connect()
    expect(connection.send({ type: 'leaveTeam' })).toBe(false)

    socket.join()
    expect(connection.send({ type: 'leaveTeam' })).toBe(true)
    expect(socket.sent).toEqual([
      { type: 'leaveTeam' },
    ])

    socket.drop()
    expect(connection.send({ type: 'leaveTeam' })).toBe(false)
  })
})

describe('closing', () => {
  it.each([
    [4000, 'roomClosed'],
    [4001, 'openedElsewhere'],
    [4004, 'notFound'],
  ])('with %i ends the connection as %s', (code, reason) => {
    const socket = connect()
    socket.join()
    socket.drop(code)
    vi.advanceTimersByTime(60_000)
    window.dispatchEvent(new Event('online'))

    expect(handlers.onClosed).toHaveBeenCalledExactlyOnceWith(reason)
    expect(handlers.onReconnecting).not.toHaveBeenCalled()
    expect(FakeWebSocket.sockets).toHaveLength(1)
  })

  it('before the room was entered is an error, not a reason to try for ever', () => {
    connect().drop()
    vi.advanceTimersByTime(60_000)

    expect(handlers.onClosed).toHaveBeenCalledExactlyOnceWith('unreachable')
    expect(FakeWebSocket.sockets).toHaveLength(1)
  })

  it('gives up on a server that says nothing', () => {
    connect()
    vi.advanceTimersByTime(20_000)
    expect(handlers.onClosed).toHaveBeenCalledExactlyOnceWith('unreachable')
  })

  it('by the app leaves no timer and no listener behind', () => {
    const socket = connect()
    socket.join()
    socket.drop()
    connection.close()
    expect(vi.getTimerCount()).toBe(0)

    setVisibility('visible')
    window.dispatchEvent(new Event('online'))
    expect(FakeWebSocket.sockets).toHaveLength(1)
    expect(handlers.onClosed).not.toHaveBeenCalled()
  })
})

describe('reconnecting', () => {
  it('waits longer after each failure, and starts over once back in', () => {
    connect().join()
    FakeWebSocket.last.drop()
    for (const [index, delay] of [
      500,
      1000,
      2000,
      4000,
      8000,
      15_000,
      15_000,
    ].entries()) {
      vi.advanceTimersByTime(delay - 1)
      expect(FakeWebSocket.sockets).toHaveLength(index + 1)
      vi.advanceTimersByTime(1)
      expect(FakeWebSocket.sockets).toHaveLength(index + 2)
      FakeWebSocket.last.drop()
    }
    expect(handlers.onClosed).not.toHaveBeenCalled()

    vi.advanceTimersByTime(15_000)
    FakeWebSocket.last.join()
    const { length } = FakeWebSocket.sockets
    FakeWebSocket.last.drop()
    vi.advanceTimersByTime(500)
    expect(FakeWebSocket.sockets).toHaveLength(length + 1)
  })

  it('does not wait when the tab comes back to the front', () => {
    connect().join()
    setVisibility('visible')
    expect(FakeWebSocket.sockets).toHaveLength(1)

    FakeWebSocket.last.drop()
    setVisibility('hidden')
    expect(FakeWebSocket.sockets).toHaveLength(1)
    setVisibility('visible')
    expect(FakeWebSocket.sockets).toHaveLength(2)

    vi.advanceTimersByTime(500)
    expect(FakeWebSocket.sockets).toHaveLength(2)
  })

  it('replaces the socket when the network is back, and hears the old one no more', () => {
    const old = connect()
    old.join()
    window.dispatchEvent(new Event('online'))
    expect(FakeWebSocket.sockets).toHaveLength(2)
    expect(handlers.onReconnecting).toHaveBeenCalledOnce()
    FakeWebSocket.last.join()
    handlers.onMessage.mockClear()

    old.receive({
      type: 'room',
      data: makeRoom(),
    })
    old.drop(4001)
    vi.advanceTimersByTime(60_000)

    expect(handlers.onMessage).not.toHaveBeenCalled()
    expect(handlers.onClosed).not.toHaveBeenCalled()
    expect(FakeWebSocket.sockets).toHaveLength(2)
  })

  it('does not create a second room when the network is back during the first try', () => {
    connect('newRoom')
    window.dispatchEvent(new Event('online'))
    expect(FakeWebSocket.sockets).toHaveLength(1)
  })
})
