import type { RouteLocationNormalized } from 'vue-router'
import { createRouter, createWebHistory } from 'vue-router'
import { toast } from 'vue-sonner'
import { gameRepository } from '@/repositories'
import { useConnectionStore, useGameDataStore, useNavidromeStore } from '@/stores'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/pages/home/HomeView.vue'),
    },
    {
      path: '/room',
      component: () => import('@/pages/room/layout/GameLayout.vue'),
      beforeEnter: beforeRoomEnter,
      children: [
        {
          path: ':id/setup',
          name: 'roomSetup',
          component: () => import('@/pages/room/setup/SetupView.vue'),

        },
        {
          path: ':id',
          name: 'roomRound',
          component: () => import(`@/pages/room/round/RoundView.vue`),
        },
        {
          path: ':id/roundResult',
          name: 'roomRoundResult',
          component: () => import(`@/pages/room/roundResult/RoundResultView.vue`),
        },
        {
          path: ':id/result',
          name: 'roomResult',
          component: () => import(`@/pages/room/result/ResultView.vue`),
        },
      ],
    },
    {
      path: '/local',
      component: () => import('@/pages/local/layout/LocalGameLayout.vue'),
      children: [
        {
          path: 'setup',
          name: 'localSetup',
          beforeEnter: beforeNavidromeEnter,
          component: () => import('@/pages/local/setup/LocalSetupView.vue'),
        },
        {
          path: ':id/round',
          name: 'localRound',
          beforeEnter: beforeLocalGameEnter,
          component: () => import('@/pages/local/round/LocalRoundView.vue'),
        },
        {
          path: ':id/result',
          name: 'localResult',
          beforeEnter: beforeLocalGameEnter,
          component: () => import('@/pages/local/result/LocalResultView.vue'),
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

async function beforeRoomEnter(to: RouteLocationNormalized) {
  const connectionStore = useConnectionStore()

  if (connectionStore.ws)
    return

  const gameDataStore = useGameDataStore()
  const roomId = to.params.id.toString()

  try {
    await new Promise<void>((resolve, reject) => {
      // An address of harmonify-api, not the `/room` page.
      connectionStore.openConnection(`/game/${roomId}`, {
        handleOpen() {},
        handleError() {
          reject(new Error('Couldn\'t connect to server'))
        },
        handleMessage(message) {
          if (message.$type === 'message/playerInfoDto') {
            gameDataStore.joinGame(roomId, message.data)
            resolve()
          }
        },
      })
    })

    return { name: 'roomSetup', params: to.params }
  }
  // eslint-disable-next-line unused-imports/no-unused-vars
  catch (e) {
    return { name: 'home' }
  }
}

async function beforeNavidromeEnter() {
  const navidromeStore = useNavidromeStore()

  if (navidromeStore.isConnected)
    return

  // On a page reload the guard runs before the application-wide session check, so it waits for it
  // instead of bouncing a perfectly valid session back to home.
  if (navidromeStore.session && await navidromeStore.verifySession() === 'connected')
    return

  toast.error('Connect to Navidrome to browse its library')
  navidromeStore.openConnectDialog()

  return { name: 'home' }
}

async function beforeLocalGameEnter(to: RouteLocationNormalized) {
  const gameId = to.params.id.toString()
  const game = await gameRepository.get(gameId)

  if (!game)
    return { name: 'localSetup' }
}

export default router
