import type { RemovableRef } from '@vueuse/core'
import { usePreferredReducedMotion, useStorage } from '@vueuse/core'
import { defineStore } from 'pinia'
import { LOCAL_STORAGE } from '@/consts'

export const useSettingsStore = defineStore('settings', {
  state: (): {
    playAnimations: RemovableRef<boolean>
    displayVisualizer: RemovableRef<boolean>
    hideScores: RemovableRef<boolean>
    defaultSaveGame: RemovableRef<boolean>
  } => {
    const prefferedMotion = usePreferredReducedMotion()

    return {
      playAnimations: useStorage<boolean>(LOCAL_STORAGE.PLAY_ANIMATIONS, prefferedMotion.value === 'no-preference'),
      displayVisualizer: useStorage<boolean>(LOCAL_STORAGE.DISPLAY_VISUALIZER, true),
      hideScores: useStorage<boolean>(LOCAL_STORAGE.HIDE_SCORES, false),
      defaultSaveGame: useStorage<boolean>(LOCAL_STORAGE.DEFAULT_SAVE_GAME, true),
    }
  },
})
