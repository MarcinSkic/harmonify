import type { GameSetup } from '@/pages/game/stores/newGame'
import { ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { reportNavidromeError } from '@/lib/navidrome'
import { useGamePages } from '@/pages/game/composables/useGamePages'
import { useCurrentGameStore, useGameFlowStore } from '@/pages/game/stores'
import { gameRepository } from '@/repositories'
import { useMusicPlayerStore } from '@/stores'

/** Starting a game from the setup view, and discarding it when the start fails or the player leaves. */
export function useGameStart(inRoom = false) {
  const router = useRouter()
  const pages = useGamePages(inRoom)
  const currentGameStore = useCurrentGameStore()
  const gameFlowStore = useGameFlowStore()
  const musicPlayerStore = useMusicPlayerStore()

  const isLoading = ref(false)

  // A game left with the browser's "back" stays saved, but is no longer the current one here.
  gameFlowStore.clearGame()

  // Set when the player goes elsewhere than to the round of the started game, which must then come to nothing.
  let hasLeft = false
  let creation: Promise<string> | null = null

  async function createGame(setup: GameSetup): Promise<string> {
    const id = await gameFlowStore.createNavidromeGame(setup)
    await gameFlowStore.startRound()
    return id
  }

  /** Only while this view is open: it opens without a game, so the current one is the one being started. */
  async function discardStartedGame() {
    // A save still under way would bring the game back. Its failure is reported by `startGame`.
    await creation?.catch(() => {})

    const id = currentGameStore.game?.id
    if (!id)
      return
    gameFlowStore.clearGame()
    try {
      await gameRepository.delete(id)
    }
    catch (error) {
      console.error('Failed to delete a game that was not started', error)
    }
  }

  // The navigation waits, so that the game is gone before Home lists the unfinished ones.
  onBeforeRouteLeave(async (to) => {
    const startedId = currentGameStore.game?.id
    if (startedId && to.path === router.resolve(pages.round(startedId)).path)
      return

    hasLeft = true
    await discardStartedGame()
  })

  /** `readSetup` is called only once the player is on: what must not change until then, the caller snapshots. */
  async function startGame(readSetup: () => GameSetup) {
    isLoading.value = true
    // Leaving may have been called off since the last attempt.
    hasLeft = false

    try {
      await musicPlayerStore.turnOn()
      if (hasLeft)
        return

      creation = createGame(readSetup())
      const id = await creation
      if (hasLeft)
        return

      await router.push(pages.round(id))
    }
    catch (error) {
      reportNavidromeError(error, 'Failed to create game')
      // After leaving, the route guard has done it, and the current game may already be another one.
      if (!hasLeft)
        await discardStartedGame()
    }
    finally {
      isLoading.value = false
    }
  }

  return { isLoading, startGame }
}
