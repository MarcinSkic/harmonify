<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  /** Seconds. */
  duration: number
}>()

const waitTime = computed(() => `${props.duration}s`)
</script>

<template>
  <div
    class="
      loading-indicator absolute top-0 left-0 h-1.5 w-screen origin-left
      bg-primary
      md:h-3
    "
  />
</template>

<style scoped>
.loading-indicator {
  animation: grow-x v-bind(waitTime) linear;
}
</style>
