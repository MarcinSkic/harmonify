<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { useId } from 'vue'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

const props = defineProps<{
  label: string
  /** The id of the label itself, for a control named with `aria-labelledby`. */
  labelId?: string
  /** The id of the labelled control. */
  for?: string
  /** Marks a value that is not the contest's own. */
  changed?: boolean
  class?: HTMLAttributes['class']
}>()

defineSlots<{
  /** `describedBy` is for the control's `aria-describedby`, so that the dot is heard along with it. */
  default: (props: { describedBy: string | undefined }) => unknown
}>()

const dotId = useId()
</script>

<template>
  <div :class="cn('flex min-w-0 flex-col items-start gap-2', props.class)">
    <!-- The dot stays out of the label, which names the control. -->
    <div class="flex items-center gap-2">
      <Label :id="labelId" :for="props.for" class="text-base">{{ label }}</Label>
      <span
        v-if="changed"
        :id="dotId"
        role="img"
        aria-label="Changed from the contest"
        class="size-2 shrink-0 rounded-full bg-primary"
      />
    </div>
    <slot :described-by="changed ? dotId : undefined" />
  </div>
</template>
