import type { RouteLocationNormalized } from 'vue-router'
import { toast } from 'vue-sonner'
import { requireNavidrome } from '@/lib/navidrome'
import { ROOM_CLOSE_MESSAGES } from '@/lib/room'
import { gameRepository } from '@/repositories'
import { useRoomStore } from '@/stores'

/** Enters the room, unless the player is already in it, and sends them to the page they belong on. */
export async function beforeRoomEnter(to: RouteLocationNormalized) {
  const roomStore = useRoomStore()

  const id = to.params.id.toString()
  // Entering again would take the room back from the other tab.
  const isOpenElsewhere = roomStore.status === 'openedElsewhere' && roomStore.roomId === id
  const result = isOpenElsewhere
    ? 'joined'
    : await roomStore.enter(id)
  // The player is already on the way elsewhere, and a redirect from here would win over that.
  if (result === 'superseded')
    return false
  if (result !== 'joined') {
    // Otherwise the host could not finish the game for as long as the server is down.
    if (to.name === 'roomHostRound' && result !== 'openedElsewhere') {
      const gameId = to.params.gameId.toString()
      const game = await gameRepository.get(gameId)
      if (game?.status === 'playing') {
        toast.error(`${ROOM_CLOSE_MESSAGES[result]}. The game goes on without the room.`)
        return {
          name: 'gameRound',
          params: { id: gameId },
        }
      }
    }
    toast.error(ROOM_CLOSE_MESSAGES[result])
    return { name: 'home' }
  }

  if (roomStore.role !== 'host') {
    return to.name === 'room'
      ? undefined
      : {
          name: 'room',
          params: { id: to.params.id },
        }
  }

  if (!await requireNavidrome())
    return { name: 'home' }

  const page = await findHostPage(to)
  return page.name === to.name && page.params.gameId === to.params.gameId
    ? undefined
    : page
}

/**
 * Where the host belongs. A game the room has under way comes first. Whether it really is, the database
 * decides, because the snapshot of the room comes a moment after the game ends.
 */
async function findHostPage(to: RouteLocationNormalized): Promise<{ name: string, params: { id: string, gameId?: string } }> {
  const roomStore = useRoomStore()
  const id = to.params.id.toString()
  const setup = {
    name: 'roomHostSetup',
    params: { id },
  }

  // With the room open in another tab, what this one knows of it is out of date.
  const announced = roomStore.status === 'openedElsewhere'
    ? null
    : roomStore.room?.game
  if (announced && announced.phase !== 'finished') {
    const { gameId } = announced
    const game = await gameRepository.get(gameId)
    if (game) {
      return {
        name: game.status === 'finished'
          ? 'roomHostResult'
          : 'roomHostRound',
        params: { id, gameId },
      }
    }
    roomStore.publishGame(null)
    return setup
  }

  const gameId = to.params.gameId?.toString()
  const game = gameId && await gameRepository.get(gameId)
  if (!game || game.roomId !== id)
    return setup
  if (to.name === 'roomHostRound' && game.status === 'playing') {
    return {
      name: 'roomHostRound',
      params: { id, gameId },
    }
  }
  if (to.name === 'roomHostResult' && game.status === 'finished') {
    return {
      name: 'roomHostResult',
      params: { id, gameId },
    }
  }
  return setup
}
