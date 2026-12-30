<script setup lang="ts">
import type { Track } from './types'
import BaseDisplay from '@/components/trackDisplay/BaseDisplay.vue'

defineProps<{
  track: Track
}>()
</script>

<template>
  <BaseDisplay
    :title="track.title"
    :author="track.artists.join(', ')"
    :album="track.album"
  />
</template>
