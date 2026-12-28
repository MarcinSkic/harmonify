import type { VueWrapper } from '@vue/test-utils'
import type { GameResult } from '@/db/schemas'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db'
import GameResultDetailView from '../GameResultDetailView.vue'

const router = vi.hoisted(() => ({
  push: vi.fn(),
  currentRoute: {
    value: {
      params: { id: '' },
    },
  },
}))
vi.mock('vue-router', async importOriginal => ({
  ...await importOriginal<typeof import('vue-router')>(),
  useRouter: () => router,
}))

let wrapper: VueWrapper | null = null

function makeResult(id: string, teamName: string): GameResult {
  return {
    id,
    createdAt: 1,
    finishedAt: 2,
    gameMode: 'category',
    teams: [
      { id: 'second', name: `${teamName} second`, totalScore: 5 },
      { id: 'first', name: `${teamName} first`, totalScore: 10 },
    ],
    rounds: [],
    selectedPlaylists: [],
  }
}

function openResult(id: string) {
  router.currentRoute.value.params.id = id
  wrapper = mount(GameResultDetailView)
}

beforeEach(async () => {
  router.push.mockClear()
  setActivePinia(createPinia())
  await db.gameResults.clear()
  await db.gameResults.bulkPut([
    makeResult('result-1', 'Red'),
    makeResult('result-2', 'Blue'),
  ])
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('the page of one game result', () => {
  it('should show the result from the address, the best team first', async () => {
    openResult('result-2')

    await vi.waitFor(() => expect(wrapper!.text()).toContain('category · 0 rounds'))
    const text = wrapper!.text()
    expect(text.indexOf('Blue first')).toBeGreaterThan(-1)
    expect(text.indexOf('Blue second')).toBeGreaterThan(text.indexOf('Blue first'))
    expect(text).not.toContain('Red')
    expect(router.push).not.toHaveBeenCalled()
  })

  it('should go back to the list when there is no such result', async () => {
    openResult('missing')

    await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith({ name: 'results' }))
    expect(wrapper!.text()).toBe('')
  })
})
