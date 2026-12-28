import type { RouteLocationNormalized } from 'vue-router'
import type { RoomCloseReason } from '@/services/roomConnection'
import type { RoomRole } from '@/stores/room'

export const ROOM_CLOSE_MESSAGES: Record<RoomCloseReason, string> = {
  roomClosed: 'The room has been closed',
  openedElsewhere: 'This room is open in another tab',
  notFound: 'No room with such id',
  unreachable: 'Couldn\'t connect to the room server',
}

const HOST_ROUTES = ['roomHostSetup', 'roomHostRound', 'roomHostResult']

type RouteAddress = Pick<RouteLocationNormalized, 'name' | 'params'>

/** Differs for every room and role, and is `undefined` outside the pages of a room. */
export function roomPageKey({ name, params }: RouteAddress): string | undefined {
  if (name === 'room')
    return `player-${params.id}`
  if (HOST_ROUTES.includes(String(name)))
    return `host-${params.id}`
  return undefined
}

/** Whether the route is a page of a room, for the player or for the host. */
export function isRoomRoute(route: RouteAddress): boolean {
  return roomPageKey(route) !== undefined
}

/** Where each role enters a room. The route guard takes the host on to the game, if there is one. */
export function roomRouteOf(role: RoomRole | null) {
  return role === 'host'
    ? 'roomHostSetup'
    : 'room'
}
