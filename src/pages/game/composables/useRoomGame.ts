import { storeToRefs } from 'pinia'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { useCurrentGameStore, useTeamsStore } from '@/pages/game/stores'
import { toGameState } from '@/pages/game/stores/gameState'
import { NavidromeService } from '@/services'
import { useRoomStore, useSettingsStore } from '@/stores'
import { teamNameSchema } from '@/types'

/** For the round and result views of a game in a room: shows the game to the players, and takes in their answers and the teams that join the room. */
export function useRoomGame() {
  const roomStore = useRoomStore()
  const settingsStore = useSettingsStore()
  const teamsStore = useTeamsStore()
  const { game } = storeToRefs(useCurrentGameStore())

  // Not saved with the game: anyone who has the link can open it, and it gives the track away.
  const coverUrl = ref<string | null>(null)
  watch(() => game.value?.currentTrackId, async (trackId, _previous, onCleanup) => {
    let isCurrent = true
    onCleanup(() => {
      isCurrent = false
    })
    coverUrl.value = null
    const albumId = trackId && game.value?.navidromeTracks[trackId]?.albumId
    if (!albumId)
      return
    // The players see a placeholder instead, which is nothing to interrupt the host with.
    const url = await NavidromeService.getPublicCoverUrl(albumId).catch(() => null)
    if (isCurrent)
      coverUrl.value = url
  }, { immediate: true })

  const state = computed(() => game.value && toGameState(game.value, {
    hideScores: settingsStore.hideScores,
    coverUrl: coverUrl.value,
  }))
  /** Not for the result of an older game, opened through the browser's history: the room has moved on. */
  const canPublish = computed(() => {
    const announced = roomStore.room?.game
    const isOutdated = state.value?.phase === 'finished' && !!announced && announced.gameId !== state.value.gameId
    return roomStore.isConnected && !isOutdated
  })
  // Compared as text, so that only a real change is sent, and everything again after a reconnect.
  watch([
    () => JSON.stringify(state.value),
    canPublish,
  ], () => {
    if (state.value && canPublish.value)
      roomStore.publishGame(state.value)
  }, { immediate: true })

  /** None when the room is in another round than the host, who may have gone on without a connection. */
  const answers = computed(() => {
    const announced = roomStore.room?.game
    return announced?.gameId === game.value?.id && announced?.roundNumber === game.value?.currentRound
      ? roomStore.answers
      : []
  })

  watch([
    () => roomStore.room?.teams,
    () => game.value?.id,
  ], ([roomTeams]) => {
    if (game.value?.status !== 'playing')
      return
    const known = new Set(game.value.teams.map(team => team.id))
    for (const { id, name } of roomTeams ?? []) {
      if (!known.has(id))
        void teamsStore.addTeam(name, id)
    }
  }, { immediate: true })

  watch(() => roomStore.teamNameError, (error) => {
    if (!error)
      return
    toast.error(error)
    roomStore.teamNameError = ''
  })

  /** Only asks the room for the team: the game gets it from there. */
  function addTeam(name: string) {
    const parsed = teamNameSchema.safeParse(name.trim() || `Team ${(roomStore.room?.teams.length ?? 0) + 1}`)
    if (!parsed.success)
      toast.error(parsed.error.issues[0].message)
    else if (!roomStore.isConnected)
      toast.error('You are not connected to the room')
    else
      roomStore.createTeam(parsed.data)
  }

  return { addTeam, answers }
}
