<script setup lang="ts">
import type { Autoplay } from './types'
import type { MusicPlayData } from '@/types'
import { Pause, Play } from '@lucide/vue'
import { useAnimate, watchOnce } from '@vueuse/core'
import { onMounted, onUnmounted, ref, watch } from 'vue'
import VolumeInput from '@/components/playback/VolumeInput.vue'
import { Button } from '@/components/ui/button'
import { useMusicPlayerStore } from '@/stores'
import AutoplayButton from './AutoplayButton.vue'

const props = defineProps<{
  musicPlayData: MusicPlayData
  /** Seconds. */
  trackDuration: number
}>()

const autoplay = defineModel<Autoplay>('autoplay', { required: true })

const musicPlayerStore = useMusicPlayerStore()

const isPlayingStarted = ref(false)
const isPlaying = ref(false)

const playButton = ref<HTMLButtonElement | null>(null)
const trackTimer = useAnimate(
  playButton,
  [
    { backgroundPositionX: '100%' },
    { backgroundPositionX: '0%' },
  ],
  {
    duration: props.trackDuration * 1000,
    iterations: 1,
    immediate: true,
    direction: 'normal',
  },
)

function handlePlayingStarted() {
  trackTimer.playbackRate.value = 1
  trackTimer.animate.value!.onfinish = handleTrackTimerFinish

  if (autoplay.value === 'never') {
    trackTimer.pause()
    isPlaying.value = false
  }
  else {
    isPlaying.value = true
  }
}

function handleTrackTimerFinish() {
  musicPlayerStore.seek(props.musicPlayData.trackStart_ms)

  if (autoplay.value === 'always') {
    if (isPlaying.value) {
      trackTimer.currentTime.value = props.trackDuration * 1000 - 1
      trackTimer.playbackRate.value = -(props.trackDuration)
      isPlaying.value = false
    }
    else {
      trackTimer.currentTime.value = 0
      trackTimer.playbackRate.value = 1
      isPlaying.value = true
    }
  }
  else {
    trackTimer.currentTime.value = 0
    trackTimer.playbackRate.value = 1
    isPlaying.value = false
  }
}

watchOnce(() => trackTimer.animate.value, (value) => {
  if (value) {
    trackTimer.currentTime.value = props.trackDuration * 1000 - 1
    trackTimer.playbackRate.value = -(props.trackDuration)
    value.onfinish = handlePlayingStarted
  }
})

function togglePlay() {
  isPlaying.value = !isPlaying.value
}

async function startPlaying() {
  if (!isPlayingStarted.value) {
    isPlayingStarted.value = true

    await musicPlayerStore.play(props.musicPlayData)
  }
  else {
    await musicPlayerStore.resume()
  }
}

async function stopPlaying() {
  await musicPlayerStore.pause()
}

watch(isPlaying, (isPlaying) => {
  if (isPlaying) {
    trackTimer.play()
    startPlaying()
  }

  else {
    /**
     * Pause music but don't pause animation if it's going in reverse, it's loading autoplay animation
     */
    if (trackTimer.playbackRate.value > 0)
      trackTimer.pause()

    stopPlaying()
  }
})

onMounted(() => {
  musicPlayerStore.preload(props.musicPlayData)
})

onUnmounted(() => {
  stopPlaying()
})
</script>

<template>
  <div class="relative flex items-center gap-4">
    <AutoplayButton v-model="autoplay" class="mr-2 ml-1" />
    <!-- eslint-disable-next-line tailwindcss/no-contradicting-classname -->
    <Button
      ref="playButton" class="
        h-20 w-32 rounded-xl
        bg-[linear-gradient(0.25turn,#1b3162_49%,50%,transparent)]
        bg-size-[200%_200%] bg-position-[100%_0]
      " :disabled="trackTimer.playbackRate.value < 0" @click="togglePlay"
    >
      <Pause v-if="isPlaying" class="size-12" />
      <Play v-else class="size-12" />
    </Button>
    <VolumeInput />
  </div>
</template>
