import type { CategorySet, CategorySetMember, FieldLimitation, FieldMinDistance } from '@/db/schemas'
import { defineStore } from 'pinia'
import { useLiveQuery } from '@/composables/useLiveQuery'
import { db } from '@/db'
import { ContestService } from '@/services'

export const useCategorySetsStore = defineStore('categorySets', () => {
  const categorySets = useLiveQuery(
    () => ContestService.getAllCategorySets(),
    [] as CategorySet[],
  )

  const allMembers = useLiveQuery(
    () => db.categorySetMembers.toArray(),
    [] as CategorySetMember[],
  )

  function getMembersForSet(setId: string): CategorySetMember[] {
    return allMembers.value
      .filter(m => m.categorySetId === setId)
      .sort((a, b) => a.order - b.order)
  }

  async function create(name: string) {
    return ContestService.addCategorySet(name)
  }

  async function update(id: string, name: string) {
    return ContestService.updateCategorySet(id, { name })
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

  async function addCategory(setId: string, categoryId: string) {
    return ContestService.addCategoryToSet(setId, categoryId)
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
    create,
    update,
    setValueLimitations,
    setMinDistances,
    remove,
    addCategory,
    removeCategory,
    moveUp,
    moveDown,
  }
})
