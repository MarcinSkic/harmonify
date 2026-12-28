import type { RouteLocationNormalized } from 'vue-router'
import { createRouter, createWebHistory, isNavigationFailure, NavigationFailureType } from 'vue-router'
import { toast } from 'vue-sonner'
import { requireNavidrome } from '@/lib/navidrome'
import { isRoomRoute, ROOM_CLOSE_MESSAGES, roomRouteOf } from '@/lib/room'
import { gameRepository } from '@/repositories'
import { useRoomStore } from '@/stores'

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
      // The host sets the game up in the views of the local game.
      path: '/room/:id/setup',
      component: () => import('@/pages/game/layout/LocalGameLayout.vue'),
      props: { inRoom: true },
      children: [
        {
          path: '',
          name: 'roomHostSetup',
          component: () => import('@/pages/game/setup/LocalSetupView.vue'),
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

/** Enters the room, unless the player is already in it, and sends them to the page of their role. */
async function beforeRoomEnter(to: RouteLocationNormalized) {
  const roomStore = useRoomStore()

  const result = await roomStore.enter(to.params.id.toString())
  // The player is already on the way elsewhere, and a redirect from here would win over that.
  if (result === 'superseded')
    return false
  if (result !== 'joined') {
    toast.error(ROOM_CLOSE_MESSAGES[result])
    return { name: 'home' }
  }

  const ownRoute = roomRouteOf(roomStore.role)
  if (to.name !== ownRoute)
    return { name: ownRoute, params: to.params }

  if (roomStore.role === 'host')
    return beforeNavidromeEnter()
}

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
