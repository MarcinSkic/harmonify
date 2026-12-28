<script setup lang="ts">
import { onMounted } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { Toaster } from '@/components/ui/sonner'
import { warnAboutUntestedVersion } from '@/lib/navidrome'
import { isRoomRoute } from '@/lib/room'
import NavidromeConnectDialog from '@/pages/navidrome/components/NavidromeConnectDialog.vue'
import { useNavidromeStore, useRoomStore } from '@/stores'
import 'vue-sonner/style.css'

const navidromeStore = useNavidromeStore()
const roomStore = useRoomStore()
const router = useRouter()
const route = useRoute()

/** Only the routes that actually need Navidrome; `/cover`, `/contests` and `/results` do not. */
function isNavidromeEntryRoute(path: string): boolean {
  return path === '/' || path.startsWith('/navidrome')
}

onMounted(async () => {
  // Runs on every route: the badge and the route guard both need to know the connection status.
  const status = await navidromeStore.verifySession()

  if (status === 'connected') {
    warnAboutUntestedVersion(navidromeStore.serverVersion)
    return
  }

  await router.isReady()

  // No session, or one that no longer works — the dialog explains why and asks for what is missing.
  if (!navidromeStore.dismissedThisSession && isNavidromeEntryRoute(route.path))
    navidromeStore.openConnectDialog()
})
</script>

<template>
  <!-- Until the first page opens, which for a room is once the server lets the player in. -->
  <div v-if="route.matched.length === 0" role="status">
    <!-- Shows after a moment, so that a fast connection does not flash it. -->
    <p v-if="roomStore.status === 'connecting'" class="
      flex h-dvh animate-in items-center justify-center delay-300 fade-in-0
      fill-mode-both
    "
    >
      Connecting to the room…
    </p>
  </div>
  <!-- Every page of a room is a new one, so that nothing passes from room to room or from a local game. -->
  <RouterView :key="isRoomRoute(route) ? route.path : undefined" />
  <NavidromeConnectDialog />
  <Toaster theme="dark" />
</template>
