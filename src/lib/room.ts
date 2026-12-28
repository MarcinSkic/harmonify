import type { RouteLocationNormalized } from 'vue-router'
import type { RoomCloseReason } from '@/services/roomConnection'
import type { RoomRole } from '@/stores/room'

export const ROOM_CLOSE_MESSAGES: Record<RoomCloseReason, string> = {
  roomClosed: 'The room has been closed',
  openedElsewhere: 'This room is open in another tab',
  notFound: 'No room with such id',
  unreachable: 'Couldn\'t connect to the room server',
}

/** Whether the route is a page of a room, for the player or for the host. */
export function isRoomRoute({ name }: Pick<RouteLocationNormalized, 'name'>): boolean {
  return name === 'room' || name === 'roomHostSetup'
}

/** The one page of a room each role has. */
export function roomRouteOf(role: RoomRole | null) {
  return role === 'host'
    ? 'roomHostSetup'
    : 'room'
}
