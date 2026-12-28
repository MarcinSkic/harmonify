import type { RouteLocationNormalized } from 'vue-router'
import { createRouter, createWebHistory, isNavigationFailure, NavigationFailureType } from 'vue-router'
import { requireNavidrome } from '@/lib/navidrome'
import { isRoomRoute } from '@/lib/room'
import { gameRepository } from '@/repositories'
import { useRoomStore } from '@/stores'
import { beforeRoomEnter } from './roomGuard'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/pages/home/HomeView.vue'),
    },
    {
      path: '/room/:id',
      component: () => import('@/pages/room/layout/RoomLayout.vue'),
      children: [
        {
          path: '',
          name: 'room',
          component: () => import('@/pages/room/RoomView.vue'),
        },
      ],
    },
    {
      // The host leads the game in the views of the local game. After the player's page, which has the same path.
      path: '/room/:id',
      component: () => import('@/pages/game/layout/LocalGameLayout.vue'),
      props: { inRoom: true },
      children: [
        {
          path: 'setup',
          name: 'roomHostSetup',
          component: () => import('@/pages/game/setup/LocalSetupView.vue'),
          props: { inRoom: true },
        },
        {
          path: 'game/:gameId/round',
          name: 'roomHostRound',
          component: () => import('@/pages/game/round/LocalRoundView.vue'),
          props: { inRoom: true },
        },
        {
          path: 'game/:gameId/result',
          name: 'roomHostResult',
          component: () => import('@/pages/game/result/LocalResultView.vue'),
          props: { inRoom: true },
        },
      ],
    },
    {
      path: '/game',
      component: () => import('@/pages/game/layout/LocalGameLayout.vue'),
      children: [
        {
          path: 'setup',
          name: 'gameSetup',
          beforeEnter: beforeNavidromeEnter,
          component: () => import('@/pages/game/setup/LocalSetupView.vue'),
        },
        {
          path: ':id/round',
          name: 'gameRound',
          beforeEnter: beforeGameEnter,
          component: () => import('@/pages/game/round/LocalRoundView.vue'),
        },
        {
          path: ':id/result',
          name: 'gameResult',
          beforeEnter: beforeGameEnter,
          component: () => import('@/pages/game/result/LocalResultView.vue'),
        },
      ],
    },
    {
      path: '/results',
      name: 'results',
      component: () => import('@/pages/results/GameResultsView.vue'),
    },
    {
      path: '/results/:id',
      name: 'resultDetail',
      component: () => import('@/pages/results/GameResultDetailView.vue'),
    },
    {
      path: '/contests',
      name: 'contests',
      component: () => import('@/pages/contests/ContestsView.vue'),
    },
    {
      path: '/contests/:id',
      name: 'contest',
      component: () => import('@/pages/contests/ContestView.vue'),
      props: true,
    },
    {
      path: '/navidrome',
      name: 'navidrome',
      component: () => import('@/pages/navidrome/NavidromeLibraryView.vue'),
      beforeEnter: beforeNavidromeEnter,
    },
    {
      path: '/cover',
      name: 'cover',
      component: () => import(`@/pages/cover/CoverCreatorView.vue`),
    },
  ],
})

// Not a guard of the routes, because those do not run when only the id in the address changes.
router.beforeEach((to) => {
  if (isRoomRoute(to))
    return beforeRoomEnter(to)
})

// The connection to a room lives as long as one of its pages is open.
router.afterEach((to, _from, failure) => {
  // A duplicated navigation ends where it wanted to, the other failures do not.
  if (failure && !isNavigationFailure(failure, NavigationFailureType.duplicated))
    return
  if (!isRoomRoute(to))
    useRoomStore().disconnect()
})

async function beforeNavidromeEnter() {
  if (!await requireNavidrome())
    return { name: 'home' }
}

async function beforeGameEnter(to: RouteLocationNormalized) {
  const gameId = to.params.id.toString()
  const game = await gameRepository.get(gameId)

  if (!game)
    return { name: 'gameSetup' }
}

export default router
