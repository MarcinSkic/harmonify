<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import type { Autoplay } from './types'
import { Repeat, Repeat1 } from '@lucide/vue'
import { computed } from 'vue'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import NoRepeat from './NoRepeat.vue'

const props = defineProps<{
  class?: HTMLAttributes['class']
}>()

const autoplay = defineModel<Autoplay>({ required: true })

const icon = computed(() => {
  switch (autoplay.value) {
    case 'always':
      return Repeat
    case 'once':
      return Repeat1
    default:
      return NoRepeat
  }
})

const tooltip = computed(() => {
  switch (autoplay.value) {
    case 'always':
      return 'Autoplay track always'
    case 'once':
      return 'Play track once at the start of round'
    default:
      return 'Don\'t play track automatically'
  }
})

function changeAutoplaySetting() {
  switch (autoplay.value) {
    case 'always':
      autoplay.value = 'once'
      break
    case 'once':
      autoplay.value = 'never'
      break
    case 'never':
      autoplay.value = 'always'
      break
  }
}
</script>

<template>
  <TooltipProvider>
    <Tooltip>
      <TooltipTrigger>
        <Button
          size="icon" variant="ghost" :class="cn(`
            size-9
            hover:bg-inherit
          `, props.class)" @click="changeAutoplaySetting"
        >
          <component
            :is="icon" class="
              size-full text-primary
              hover:text-primary/80
            "
          />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        <p>{{ tooltip }}</p>
      </TooltipContent>
    </Tooltip>
  </TooltipProvider>
</template>
