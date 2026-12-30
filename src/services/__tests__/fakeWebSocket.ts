import type { Room, RoomClientMessage, RoomServerMessage } from '@/types'
import { vi } from 'vitest'
import { roomClientMessageSchema } from '@/types'

export const SERVER_URL = 'ws://rooms.test'

/** A WebSocket whose other end is the spec. */
export class FakeWebSocket extends EventTarget {
  static readonly OPEN = 1
  static sockets: FakeWebSocket[] = []

  readyState = 0
  sent: RoomClientMessage[] = []

  constructor(readonly url: string) {
    super()
    FakeWebSocket.sockets.push(this)
  }

  static get last() {
    return FakeWebSocket.sockets.at(-1)!
  }

  send(data: string) {
    this.sent.push(roomClientMessageSchema.parse(JSON.parse(data)))
  }

  close() {
    this.readyState = 3
  }

  receiveRaw(data: string) {
    this.dispatchEvent(new MessageEvent('message', { data }))
  }

  receive(message: RoomServerMessage) {
    this.receiveRaw(JSON.stringify(message))
  }

  /** Accepts the connection and lets the player in, with the first snapshot of the room. */
  join(data: Partial<Extract<RoomServerMessage, { type: 'joined' }>['data']> = {}, room: Partial<Room> = {}) {
    this.readyState = FakeWebSocket.OPEN
    this.receive({
      type: 'joined',
      data: {
        roomId: '1234',
        playerId: 'me',
        token: 'secret',
        isHost: false,
        ...data,
      },
    })
    this.receive({
      type: 'room',
      data: makeRoom({ id: data.roomId ?? '1234', ...room }),
    })
  }

  /** 1006 is what a broken connection gives. */
  drop(code = 1006) {
    this.readyState = 3
    this.dispatchEvent(new CloseEvent('close', { code }))
  }
}

export function installFakeWebSocket() {
  FakeWebSocket.sockets = []
  vi.stubGlobal('WebSocket', FakeWebSocket)
  vi.stubEnv('VITE_WEB_SOCKET_URL', SERVER_URL)
}

export function makeRoom(room: Partial<Room> = {}): Room {
  return {
    id: '1234',
    hostConnected: true,
    players: [],
    teams: [],
    game: null,
    answeredTeamIds: [],
    ...room,
  }
}
