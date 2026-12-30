<script setup lang="ts">
import { Copy } from '@lucide/vue'
import { useClipboard } from '@vueuse/core'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'

const route = useRoute()
const router = useRouter()

// `legacy`, because the clipboard API is missing on a page served over plain HTTP.
const { copy } = useClipboard({ legacy: true })

async function copyLink() {
  const { href } = router.resolve({
    name: 'room',
    params: { id: route.params.id },
  })
  await copy(new URL(href, window.location.origin).href)
  toast.success('Room link copied to clipboard!')
}
</script>

<template>
  <div class="flex min-w-0 items-center gap-1 pl-2">
    <span class="truncate text-sm font-medium">Room {{ route.params.id }}</span>
    <Button
      variant="ghost"
      size="icon"
      type="button"
      aria-label="Copy room link"
      @click="copyLink"
    >
      <Copy />
    </Button>
  </div>
</template>
