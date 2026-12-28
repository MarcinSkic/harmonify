import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { gameRepository } from '@/repositories'
import router from '@/router'
import { useNavidromeStore } from '@/stores'

// The guard is what is tested, so the views behind the routes are not loaded.
vi.mock('@/pages/game/layout/LocalGameLayout.vue', () => ({
  default: { template: '<div />' },
}))
vi.mock('@/pages/game/setup/LocalSetupView.vue', () => ({
  default: { template: '<div />' },
}))
vi.mock('@/pages/game/round/LocalRoundView.vue', () => ({
  default: { template: '<div />' },
}))
vi.mock('@/pages/game/result/LocalResultView.vue', () => ({
  default: { template: '<div />' },
}))
vi.mock('@/pages/home/HomeView.vue', () => ({
  default: { template: '<div />' },
}))

beforeEach(async () => {
  setActivePinia(createPinia())
  // The setup a missing game leads to lets only a connected player in.
  useNavidromeStore().status = 'connected'
  vi.restoreAllMocks()
  await router.push('/')
})

describe('beforeGameEnter', () => {
  it.each(['round', 'result'])('should send a game that is not saved from %s to the setup', async (page) => {
    await router.push(`/game/missing/${page}`)

    expect(router.currentRoute.value.name).toBe('gameSetup')
  })

  it.each([
    ['round', 'gameRound'],
    ['result', 'gameResult'],
  ])('should let a saved game into %s', async (page, routeName) => {
    const get = vi.spyOn(gameRepository, 'get').mockResolvedValue({} as never)

    await router.push(`/game/saved/${page}`)

    expect(get).toHaveBeenCalledWith('saved')
    expect(router.currentRoute.value.name).toBe(routeName)
  })
})
