<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

const props = defineProps<{
  label: string
  /** The id of the label itself, for a control named with `aria-labelledby`. */
  labelId?: string
  /** The id of the labelled control. */
  for?: string
  class?: HTMLAttributes['class']
}>()
</script>

<template>
  <div :class="cn('flex min-w-0 flex-col items-start gap-2', props.class)">
    <Label :id="labelId" :for="props.for" class="text-base">{{ label }}</Label>
    <slot />
  </div>
</template>
