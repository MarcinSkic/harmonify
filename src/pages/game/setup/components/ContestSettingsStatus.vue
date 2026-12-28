<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'
import { Button } from '@/components/ui/button'

defineProps<{
  /** How many settings the player changed from the contest's own. */
  changedCount: number
}>()

const emit = defineEmits<{
  reset: []
}>()

const status = useTemplateRef('status')

/** The button goes away with the changes, and would take the focus with it. */
async function reset() {
  emit('reset')
  await nextTick()
  status.value?.focus()
}
</script>

<template>
  <div class="flex min-h-9 flex-wrap items-center justify-between gap-x-2">
    <p
      ref="status"
      role="status"
      tabindex="-1"
      class="text-sm text-muted-foreground outline-hidden"
    >
      <template v-if="changedCount === 0">
        Settings from this contest
      </template>
      <template v-else>
        {{ changedCount }} {{ changedCount === 1 ? 'setting' : 'settings' }} changed
      </template>
    </p>
    <Button
      v-if="changedCount > 0"
      type="button"
      variant="link"
      size="sm"
      class="px-0"
      @click="reset"
    >
      Reset to contest defaults
    </Button>
  </div>
</template>
