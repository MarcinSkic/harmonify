<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { nextTick, ref, useTemplateRef } from 'vue'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import { cn } from '@/lib/utils'

const props = defineProps<{
  id: string
  /** What the buttons change: "Increase rounds". */
  name: string
  value: number
  min: number
  max?: number
  describedBy?: string
  class?: HTMLAttributes['class']
}>()

const emit = defineEmits<{
  change: [value: number]
}>()

/**
 * A cleared field (`undefined`) is not a value to save — the field is re-keyed back to the current
 * number instead, since the NumberField keeps showing what was typed otherwise.
 */
const fieldKey = ref(0)
const input = useTemplateRef<{ $el: HTMLInputElement }>('input')

async function restoreValue() {
  // Cleared with Enter rather than by leaving: the focus would be lost with the old input.
  const hadFocus = document.activeElement === input.value?.$el
  fieldKey.value++
  await nextTick()
  if (hadFocus)
    input.value?.$el.focus()
}

function change(value: number | undefined) {
  if (value === undefined || Number.isNaN(value))
    restoreValue()
  else if (value !== props.value)
    emit('change', value)
}
</script>

<template>
  <NumberField
    :id="id"
    :key="fieldKey"
    :model-value="value"
    :min="min"
    :max="max"
    :class="cn('flex items-stretch gap-0', props.class)"
    @update:model-value="change"
  >
    <NumberFieldContent class="min-w-0 flex-1">
      <NumberFieldDecrement :aria-label="`Decrease ${name}`" />
      <NumberFieldInput ref="input" :aria-describedby="describedBy" :class="$slots.addon && `
        rounded-r-none
      `"
      />
      <NumberFieldIncrement :aria-label="`Increase ${name}`" />
    </NumberFieldContent>
    <div
      v-if="$slots.addon"
      class="
        flex w-max items-center rounded-r-md border border-l-0 bg-muted px-3
        text-muted-foreground
      "
    >
      <slot name="addon" />
    </div>
  </NumberField>
</template>
