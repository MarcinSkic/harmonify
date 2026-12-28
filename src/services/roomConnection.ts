import type { RoomClientMessage, RoomServerMessage } from '@/types'
import { describeFirstIssue } from '@/lib/zodIssue'
import { roomServerMessageSchema } from '@/types'

/** Why a connection has ended for good. `unreachable`: the room was never entered in the first place. */
export type RoomCloseReason = 'roomClosed' | 'openedElsewhere' | 'notFound' | 'unreachable'

export type RoomTarget = 'newRoom' | { roomId: string, token?: string }

export interface RoomConnectionHandlers {
  /** The first message after every connect or reconnect is `joined`. */
  onMessage: (message: RoomServerMessage) => void
  /** The connection is lost and is being restored on its own. */
  onReconnecting: () => void
  /** Not called after `close()`. */
  onClosed: (reason: RoomCloseReason) => void
}

export interface RoomConnection {
  /** `false` when there is no connection at the moment, and the message is not sent. */
  send: (message: RoomClientMessage) => boolean
  close: () => void
}

/** Any other code means a broken connection. */
const CLOSE_REASONS: Partial<Record<number, RoomCloseReason>> = {
  4000: 'roomClosed',
  4001: 'openedElsewhere',
  4004: 'notFound',
}

const RETRY_DELAYS_MS = [500, 1000, 2000, 4000, 8000, 15_000]
/** For a server that accepts the connection, or does not refuse it, and then stays silent. */
const JOIN_TIMEOUT_MS = 20_000

/** An address of harmonify-api, not the `/room` page. */
function roomPath(roomId: string, token?: string): string {
  const path = `/game/${encodeURIComponent(roomId)}`
  return token
    ? `${path}?token=${encodeURIComponent(token)}`
    : path
}

/** `null` when it cannot be read. The content stays out of the log, because it may hold the token. */
function parseMessage(raw: unknown): RoomServerMessage | null {
  let content: unknown
  try {
    content = JSON.parse(String(raw))
  }
  catch {
    console.error('The room server sent a message that is not JSON')
    return null
  }

  const parsed = roomServerMessageSchema.safeParse(content)
  if (parsed.success)
    return parsed.data

  console.error('The room server sent an unknown message', describeFirstIssue(parsed.error))
  return null
}

/** One stay in a room, over as many WebSockets as it takes. Once entered, it is given up only by a close code or `close()`. */
export function open(target: RoomTarget, handlers: RoomConnectionHandlers): RoomConnection {
  let path = target === 'newRoom'
    ? '/create'
    : roomPath(target.roomId, target.token)

  let socket: WebSocket | null = null
  let socketListeners = new AbortController()
  const pageListeners = new AbortController()

  let hasEntered = false
  let isJoined = false
  let failedRetries = 0
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let joinTimer: ReturnType<typeof setTimeout> | undefined

  /** From here on nothing the socket does is heard. */
  function dropSocket() {
    socketListeners.abort()
    clearTimeout(joinTimer)
    clearTimeout(retryTimer)
    retryTimer = undefined
    isJoined = false
    socket?.close()
    socket = null
  }

  function connect() {
    dropSocket()
    socketListeners = new AbortController()
    const { signal } = socketListeners
    socket = new WebSocket(`${import.meta.env.VITE_WEB_SOCKET_URL}${path}`)
    socket.addEventListener('message', event => receive(event.data), { signal })
    socket.addEventListener('close', event => handleLoss(event.code), { signal })
    joinTimer = setTimeout(handleLoss, JOIN_TIMEOUT_MS)
  }

  function receive(raw: unknown) {
    const message = parseMessage(raw)
    if (!message)
      return

    if (message.type === 'joined') {
      path = roomPath(message.data.roomId, message.data.token)
      hasEntered = true
      isJoined = true
      failedRetries = 0
      clearTimeout(joinTimer)
    }
    handlers.onMessage(message)
  }

  function handleLoss(code?: number) {
    dropSocket()
    const reason = (code && CLOSE_REASONS[code]) || (hasEntered ? null : 'unreachable')
    if (reason) {
      close()
      handlers.onClosed(reason)
      return
    }

    retryTimer = setTimeout(connect, RETRY_DELAYS_MS[Math.min(failedRetries, RETRY_DELAYS_MS.length - 1)])
    failedRetries++
    handlers.onReconnecting()
  }

  function close() {
    pageListeners.abort()
    dropSocket()
  }

  // The browser slows timers down in a hidden tab, so the next try may still be far away.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && retryTimer !== undefined)
      connect()
  }, { signal: pageListeners.signal })

  // A socket from before the network went away can look open long after it is dead.
  window.addEventListener('online', () => {
    if (!hasEntered)
      return
    failedRetries = 0
    connect()
    handlers.onReconnecting()
  }, { signal: pageListeners.signal })

  connect()

  return {
    send(message) {
      if (!isJoined || socket?.readyState !== WebSocket.OPEN)
        return false
      socket.send(JSON.stringify(message))
      return true
    },
    close,
  }
}
