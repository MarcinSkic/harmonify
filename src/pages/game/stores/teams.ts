import { defineStore, storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useCurrentGameStore } from './currentGame'

export const useTeamsStore = defineStore('teams', () => {
  const currentGameStore = useCurrentGameStore()
  const { game } = storeToRefs(currentGameStore)

  const sortedTeams = computed(() => {
    if (!game.value)
      return []
    return [...game.value.teams].sort((a, b) => b.score - a.score)
  })

  const currentTeam = computed(() => {
    const id = game.value?.currentTeamId
    if (!id)
      return undefined
    return game.value?.teams.find(t => t.id === id)
  })

  /** Whose turn comes after `fromId`, skipping disabled teams; the first enabled one when `fromId` is not enabled itself. */
  function getNextEnabledTeamId(fromId: string | undefined): string | undefined {
    if (!game.value)
      return undefined
    const enabled = game.value.teams.filter(t => !t.disabled)
    if (enabled.length === 0)
      return undefined
    const idx = fromId
      ? enabled.findIndex(t => t.id === fromId)
      : -1
    if (idx === -1)
      return enabled[0].id
    return enabled[(idx + 1) % enabled.length].id
  }

  async function setCurrentTeam(teamId: string) {
    if (!game.value)
      return
    const team = game.value.teams.find(t => t.id === teamId)
    if (!team || team.disabled)
      return
    game.value.currentTeamId = teamId
    await currentGameStore.persist()
  }

  async function setTakeoverTeam(teamId: string) {
    if (!game.value)
      return
    game.value.takeoverTeamId = teamId
    await currentGameStore.persist()
  }

  async function toggleTeamDisabled(teamId: string) {
    if (!game.value)
      return
    const team = game.value.teams.find(t => t.id === teamId)
    if (!team)
      return
    team.disabled = !team.disabled
    if (team.disabled && game.value.currentTeamId === teamId)
      game.value.currentTeamId = getNextEnabledTeamId(teamId)
    await currentGameStore.persist()
  }

  /** `id` comes with a team of a room. */
  async function addTeam(name: string, id: string = crypto.randomUUID()) {
    if (!game.value)
      return

    const existingRoundCount = game.value.teams[0]?.roundScores.length ?? 0

    const newTeam = {
      id,
      name: name.trim() || `Team ${game.value.teams.length + 1}`,
      score: 0,
      roundScores: Array.from<number>({ length: existingRoundCount }).fill(0),
      disabled: false,
    }

    game.value.teams.push(newTeam)
    await currentGameStore.persist()
  }

  return {
    sortedTeams,
    currentTeam,
    getNextEnabledTeamId,
    setCurrentTeam,
    setTakeoverTeam,
    toggleTeamDisabled,
    addTeam,
  }
})
