import type { Contest, ContestSettingsOverrides } from '@/db/schemas'
import type { FieldLimitation, FieldMinDistance } from '@/engine'
import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useLiveQuery } from '@/composables/useLiveQuery'
import { ContestService } from '@/services'
import { useContestOverridesStore } from './contestOverrides'

export const useContestsStore = defineStore('contests', () => {
  /** `null` until the first read, so that a list not read yet is not taken for an empty one. */
  const loaded = useLiveQuery<Contest[] | null>(
    () => ContestService.observeAllContests(),
    null,
  )
  const contests = computed(() => loaded.value ?? [])
  const isLoaded = computed(() => loaded.value !== null)

  async function create(name: string) {
    return ContestService.addContest(name)
  }

  async function duplicate(id: string) {
    return ContestService.duplicateContest(id)
  }

  async function update(id: string, name: string) {
    return ContestService.updateContest(id, { name })
  }

  async function setBasePoints(id: string, basePoints: number) {
    return ContestService.updateContest(id, { basePoints })
  }

  async function setValueLimitations(contestId: string, limitations: FieldLimitation[]) {
    return ContestService.setContestValueLimitations(contestId, limitations)
  }

  async function setMinDistances(contestId: string, distances: FieldMinDistance[]) {
    return ContestService.setContestMinDistances(contestId, distances)
  }

  async function updateSettings(contestId: string, patch: ContestSettingsOverrides) {
    return ContestService.updateContestSettings(contestId, patch)
  }

  async function remove(id: string) {
    await ContestService.deleteContest(id)
    useContestOverridesStore().reset(id)
  }

  async function addDimension(contestId: string, name: string) {
    return ContestService.addDimension(contestId, name)
  }

  async function updateDimension(contestId: string, dimensionId: string, patch: ContestService.DimensionPatch) {
    return ContestService.updateDimension(contestId, dimensionId, patch)
  }

  async function removeDimension(contestId: string, dimensionId: string) {
    return ContestService.removeDimension(contestId, dimensionId)
  }

  async function addCategory(contestId: string, dimensionId: string, data: ContestService.CategoryInput) {
    return ContestService.addCategory(contestId, dimensionId, data)
  }

  async function updateCategory(contestId: string, categoryId: string, dimensionId: string, data: ContestService.CategoryInput) {
    return ContestService.updateCategory(contestId, categoryId, dimensionId, data)
  }

  async function removeCategory(contestId: string, categoryId: string) {
    return ContestService.removeCategory(contestId, categoryId)
  }

  async function moveCategory(contestId: string, categoryId: string, dimensionId: string, index: number) {
    return ContestService.moveCategory(contestId, categoryId, dimensionId, index)
  }

  async function copyCategories(contestId: string, dimensionId: string, sourceContestId: string, categoryIds: string[]) {
    return ContestService.copyCategories(contestId, dimensionId, sourceContestId, categoryIds)
  }

  return {
    contests,
    isLoaded,
    create,
    duplicate,
    update,
    setBasePoints,
    setValueLimitations,
    setMinDistances,
    updateSettings,
    remove,
    addDimension,
    updateDimension,
    removeDimension,
    addCategory,
    updateCategory,
    removeCategory,
    moveCategory,
    copyCategories,
  }
})
