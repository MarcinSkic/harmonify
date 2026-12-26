<script setup lang="ts">
import type { DropdownMenuItemEmits, DropdownMenuItemProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { DropdownMenuItem, useForwardPropsEmits } from 'reka-ui'
import { computed } from 'vue'
import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<DropdownMenuItemProps & {
    class?: HTMLAttributes['class']
    variant?: 'default' | 'destructive'
  }>(),
  {
    variant: 'default',
  },
)
const emits = defineEmits<DropdownMenuItemEmits>()

const delegatedProps = computed(() => {
  const { class: _, variant: __, ...delegated } = props

  return delegated
})

const forwarded = useForwardPropsEmits(delegatedProps, emits)
</script>

<template>
  <DropdownMenuItem
    v-bind="forwarded"
    :class="cn(
      `
        relative flex min-h-10 cursor-pointer items-center gap-2 rounded-sm
        px-2.5 py-1.5 text-sm wrap-anywhere outline-hidden select-none
        focus:bg-accent focus:text-accent-foreground
        data-disabled:pointer-events-none data-disabled:opacity-50
        [&_svg]:size-4 [&_svg]:shrink-0
      `,
      variant === 'destructive' && `
        text-red-300
        focus:text-red-300
      `,
      props.class,
    )"
  >
    <slot />
  </DropdownMenuItem>
</template>
