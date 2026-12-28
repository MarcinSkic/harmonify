import { useRouter } from 'vue-router'

/**
 * The addresses of the game's pages, and the id of the game in the current one. The only place that knows
 * how a game in a room differs in them from a local one.
 */
export function useGamePages(inRoom = false) {
  const router = useRouter()

  if (!inRoom) {
    return {
      routeGameId: () => router.currentRoute.value.params.id as string,
      setup: () => ({ name: 'gameSetup' }),
      round: (gameId: string) => ({
        name: 'gameRound',
        params: { id: gameId },
      }),
      result: (gameId: string) => ({
        name: 'gameResult',
        params: { id: gameId },
      }),
    }
  }

  // Read once, because every room has pages of its own.
  const { id } = router.currentRoute.value.params
  return {
    routeGameId: () => router.currentRoute.value.params.gameId as string,
    setup: () => ({
      name: 'roomHostSetup',
      params: { id },
    }),
    round: (gameId: string) => ({
      name: 'roomHostRound',
      params: { id, gameId },
    }),
    result: (gameId: string) => ({
      name: 'roomHostResult',
      params: { id, gameId },
    }),
  }
}
