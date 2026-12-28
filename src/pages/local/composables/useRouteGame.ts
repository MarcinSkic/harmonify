import { onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useCurrentGameStore, useLocalGameStore } from '@/pages/local/stores'

/**
 * For the views of one local game: makes sure the store holds the game whose id is in the route, and
 * no other. A different game is cleared right away, before the view renders for the first time.
 */
export function useRouteGame() {
  const router = useRouter()
  const currentGameStore = useCurrentGameStore()
  const localGameStore = useLocalGameStore()
  const gameId = router.currentRoute.value.params.id as string

  if (currentGameStore.game?.id !== gameId)
    localGameStore.clearGame()

  let hasLeft = false
  onBeforeUnmount(() => {
    hasLeft = true
  })

  /**
   * Resumes the game unless the store already holds it, and goes to the setup when there is no such
   * game. `true` when the view can go on with the game; `false` also when the player has left in the
   * meantime, and then nothing else happens.
   */
  async function loadRouteGame(): Promise<boolean> {
    if (currentGameStore.game?.id === gameId)
      return true

    const resumed = await localGameStore.resumeGame(gameId)
    if (hasLeft || resumed === 'superseded')
      return false
    if (!resumed)
      router.push({ name: 'localSetup' })
    return resumed
  }

  return { loadRouteGame }
}
