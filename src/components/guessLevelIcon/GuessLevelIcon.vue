<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import type { LocalGuessLevel } from '@/engine'
import { CircleCheck, CircleMinus, CircleX, ShieldQuestion, Zap } from '@lucide/vue'
import { toRefs } from '@vueuse/core'
import { computed } from 'vue'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

const props = defineProps<{
  guessLevel: LocalGuessLevel
  class?: HTMLAttributes['class']
}>()

const [icon, color, message] = toRefs(computed(() => {
  switch (props.guessLevel) {
    case 'full':
      return [CircleCheck, 'text-green-500', 'Guessed track']
    case 'artist':
      return [CircleMinus, 'text-yellow-500', 'Guessed artist']
    case 'none':
      return [CircleX, 'text-red-500', 'Incorrect guess']
    case 'takeover':
      return [Zap, 'text-amber-400', 'Takeover']
    default:
      return [ShieldQuestion, 'text-purple-500', 'Unknown status']
  }
}))
</script>

<template>
  <TooltipProvider>
    <Tooltip>
      <TooltipTrigger>
        <component
          :is="icon" :class="cn(`size-4 min-h-4 min-w-4 cursor-default`, color, props.class)"
        />
      </TooltipTrigger>
      <TooltipContent>
        <p>{{ message }}</p>
      </TooltipContent>
    </Tooltip>
  </TooltipProvider>
</template>
