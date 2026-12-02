import type { Category } from '@/db/schemas'
import { defineStore } from 'pinia'
import { useLiveQuery } from '@/composables/useLiveQuery'
import { ContestService } from '@/services'

type NewCategoryInput = Omit<Category, 'id' | 'createdAt'>

export const useCategoriesStore = defineStore('categories', () => {
  const categories = useLiveQuery(
    () => ContestService.getAllCategories(),
    [] as Category[],
  )

  async function create(data: NewCategoryInput) {
    return ContestService.addCategory(data)
  }

  async function update(
    id: string,
    patch: Partial<Omit<Category, 'id' | 'createdAt'>>,
  ) {
    return ContestService.updateCategory(id, patch)
  }

  async function remove(id: string) {
    return ContestService.deleteCategory(id)
  }

  return {
    categories,
    create,
    update,
    remove,
  }
})
