import type { CategoryDimension, CategorySet, CategorySetMember, FieldLimitation, FieldMinDistance } from '@/db/schemas'
import { defineStore } from 'pinia'
import { useLiveQuery } from '@/composables/useLiveQuery'
import { db } from '@/db'
import { ContestService } from '@/services'

/** A dimension of a set together with its members, ordered within the dimension. */
export interface DimensionWithMembers {
  dimension: CategoryDimension
  members: CategorySetMember[]
}

export const useCategorySetsStore = defineStore('categorySets', () => {
  const categorySets = useLiveQuery(
    () => ContestService.getAllCategorySets(),
    [] as CategorySet[],
  )

  const allMembers = useLiveQuery(
    () => db.categorySetMembers.toArray(),
    [] as CategorySetMember[],
  )

  function getDimensions(setId: string): CategoryDimension[] {
    return categorySets.value.find(s => s.id === setId)?.dimensions ?? []
  }

  /** Grouped by dimension (in the set's dimension order), then by `order` within each dimension. */
  function getMembersForSet(setId: string): CategorySetMember[] {
    return ContestService.sortMembersByDimension(
      allMembers.value.filter(m => m.categorySetId === setId),
      getDimensions(setId),
    )
  }

  function getDimensionsWithMembers(setId: string): DimensionWithMembers[] {
    const members = getMembersForSet(setId)
    return getDimensions(setId).map(dimension => ({
      dimension,
      members: members.filter(m => m.dimensionId === dimension.id),
    }))
  }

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

  async function addCategory(setId: string, dimensionId: string, categoryId: string) {
    return ContestService.addCategoryToSet(setId, dimensionId, categoryId)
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
    allMembers,
    getMembersForSet,
    getDimensionsWithMembers,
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
    removeCategory,
    moveUp,
    moveDown,
  }
})
