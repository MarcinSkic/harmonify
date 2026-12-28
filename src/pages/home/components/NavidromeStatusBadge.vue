<script setup lang="ts">
import { LogOut } from '@lucide/vue'
import { useElementHover, useFocus } from '@vueuse/core'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Button } from '@/components/ui/button'
import { useNavidromeStore } from '@/stores'

const navidromeStore = useNavidromeStore()
const router = useRouter()

const rootElement = ref<HTMLDivElement | null>(null)
const mainButton = ref<HTMLButtonElement | null>(null)
const isHovered = useElementHover(rootElement)
const { focused: isKeyboardFocused } = useFocus(mainButton, { focusVisible: true })

const isVersionVisible = computed(() => isHovered.value || isKeyboardFocused.value)

const host = computed(() => {
  const baseUrl = navidromeStore.session?.baseUrl
  if (!baseUrl)
    return ''

  try {
    return new URL(baseUrl).host
  }
  catch {
    return baseUrl
  }
})

const label = computed(() => {
  if (navidromeStore.status === 'connected') {
    return isVersionVisible.value && navidromeStore.serverVersion
      ? `${host.value} · ${navidromeStore.serverVersion}`
      : host.value
  }

  if (navidromeStore.status === 'connecting')
    return 'Connecting...'

  if (navidromeStore.status === 'expired')
    return 'Session expired'

  return 'Not connected'
})

const dotClass = computed(() => {
  if (navidromeStore.status === 'connected')
    return 'bg-green-500'

  if (navidromeStore.status === 'expired')
    return 'bg-amber-500'

  return 'bg-muted-foreground'
})

function handleClick() {
  if (navidromeStore.isConnected)
    router.push({ name: 'navidrome' })
  else
    navidromeStore.openConnectDialog()
}
</script>

<template>
  <div
    ref="rootElement"
    class="
      flex items-center gap-1 rounded-full border bg-card py-1 pr-1 pl-3 text-sm
      shadow-sm
    "
  >
    <button
      ref="mainButton"
      type="button"
      class="flex items-center gap-2"
      :title="navidromeStore.session?.baseUrl"
      @click="handleClick"
    >
      <span class="size-2 shrink-0 rounded-full" :class="dotClass" />
      <span>{{ label }}</span>
    </button>
    <Button
      v-if="navidromeStore.isConnected"
      variant="ghost"
      size="icon"
      class="size-7"
      title="Disconnect"
      @click="navidromeStore.disconnect()"
    >
      <LogOut class="size-4" />
    </Button>
  </div>
</template>
