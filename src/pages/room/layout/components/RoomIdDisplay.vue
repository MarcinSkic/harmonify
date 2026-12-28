<script setup lang="ts">
import { Copy } from '@lucide/vue'
import { useClipboard } from '@vueuse/core'
import { useRoute } from 'vue-router'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'

const route = useRoute()

const { copy } = useClipboard()
function copyId() {
  copy(new URL(route.fullPath, window.location.origin).href)
  toast.success('Room URL copied to clipboard!')
}
</script>

<template>
  <div class="ml-2 flex items-center gap-3">
    <span>
      Room: {{ route.params.id }}
    </span>
    <Button v-if="route.name === 'roomSetup'" variant="ghost" size="icon">
      <Copy @click="copyId" />
    </Button>
  </div>
</template>
