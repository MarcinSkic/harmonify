import type { LocalGame } from '@/db/schemas'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { gameRepository } from '@/repositories'

/** The game being played and saving it. It holds no rules: the other stores of the game change it. */
export const useCurrentGameStore = defineStore('currentGame', () => {
  const game = ref<LocalGame | null>(null)

  async function persist() {
    if (!game.value)
      return
    // The repository takes plain data, and `game` is a reactive proxy all the way down
    await gameRepository.save(JSON.parse(JSON.stringify(game.value)) as LocalGame)
  }

  return { game, persist }
})
