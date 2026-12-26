import type { CategorySet, FieldLimitation, FieldMinDistance } from '@/db/schemas'
import { defineStore } from 'pinia'
import { useLiveQuery } from '@/composables/useLiveQuery'
import { ContestService } from '@/services'

export const useCategorySetsStore = defineStore('categorySets', () => {
  const categorySets = useLiveQuery(
    () => ContestService.getAllCategorySets(),
    [] as CategorySet[],
  )

  async function create(name: string) {
    return ContestService.addCategorySet(name)
  }

  async function update(id: string, name: string) {
    return ContestService.updateCategorySet(id, { name })
  }

  async function setBasePoints(id: string, basePoints: number) {
    return ContestService.updateCategorySet(id, { basePoints })
  }

  async function setValueLimitations(setId: string, limitations: FieldLimitation[]) {
    return ContestService.setCategorySetValueLimitations(setId, limitations)
  }

  async function setMinDistances(setId: string, distances: FieldMinDistance[]) {
    return ContestService.setCategorySetMinDistances(setId, distances)
  }

  async function remove(id: string) {
    return ContestService.deleteCategorySet(id)
  }

  async function addDimension(setId: string, name: string) {
    return ContestService.addDimension(setId, name)
  }

  async function updateDimension(setId: string, dimensionId: string, patch: ContestService.DimensionPatch) {
    return ContestService.updateDimension(setId, dimensionId, patch)
  }

  async function removeDimension(setId: string, dimensionId: string) {
    return ContestService.removeDimension(setId, dimensionId)
  }

  async function addCategory(setId: string, dimensionId: string, data: ContestService.CategoryInput) {
    return ContestService.addCategoryToSet(setId, dimensionId, data)
  }

  async function updateCategory(setId: string, categoryId: string, data: ContestService.CategoryInput) {
    return ContestService.updateCategoryInSet(setId, categoryId, data)
  }

  async function removeCategory(setId: string, categoryId: string) {
    return ContestService.removeCategoryFromSet(setId, categoryId)
  }

  async function moveUp(setId: string, categoryId: string) {
    return ContestService.moveCategoryInSet(setId, categoryId, 'up')
  }

  async function moveDown(setId: string, categoryId: string) {
    return ContestService.moveCategoryInSet(setId, categoryId, 'down')
  }

  return {
    categorySets,
    create,
    update,
    setBasePoints,
    setValueLimitations,
    setMinDistances,
    remove,
    addDimension,
    updateDimension,
    removeDimension,
    addCategory,
    updateCategory,
    removeCategory,
    moveUp,
    moveDown,
  }
})
