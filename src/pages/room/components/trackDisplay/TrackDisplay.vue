<script setup lang="ts">
import type { SpotifyTrack } from '@/types'
import BaseDisplay from '@/components/trackDisplay/BaseDisplay.vue'

defineProps<{
  track: SpotifyTrack
}>()
</script>

<template>
  <BaseDisplay
    :title="track.name"
    :author="track.artists.map(artist => artist.name).join(', ')"
    :album="track.album.name"
  />
</template>
