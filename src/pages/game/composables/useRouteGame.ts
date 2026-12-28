import { onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useGamePages } from '@/pages/game/composables/useGamePages'
import { useCurrentGameStore, useGameFlowStore } from '@/pages/game/stores'

/**
 * For the views of one local game: makes sure the current game is the one whose id is in the route, and
 * no other. A different game is cleared right away, before the view renders for the first time.
 */
export function useRouteGame(inRoom = false) {
  const router = useRouter()
  const currentGameStore = useCurrentGameStore()
  const gameFlowStore = useGameFlowStore()
  const pages = useGamePages(inRoom)
  const gameId = pages.routeGameId()

  if (currentGameStore.game?.id !== gameId)
    gameFlowStore.clearGame()

  let hasLeft = false
  onBeforeUnmount(() => {
    hasLeft = true
  })

  /**
   * Resumes the game unless it is the current one already, and goes to the setup when there is no such
   * game. `true` when the view can go on with the game; `false` also when the player has left in the
   * meantime, and then nothing else happens.
   */
  async function loadRouteGame(): Promise<boolean> {
    if (currentGameStore.game?.id === gameId)
      return true

    const resumed = await gameFlowStore.resumeGame(gameId)
    if (hasLeft || resumed === 'superseded')
      return false
    if (!resumed)
      router.push(pages.setup())
    return resumed
  }

  return { loadRouteGame }
}
