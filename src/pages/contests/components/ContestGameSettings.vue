<script setup lang="ts">
import type { Contest, ContestSettingsOverrides } from '@/db/schemas'
import { computed, shallowRef, watch } from 'vue'
import { toast } from 'vue-sonner'
import { GameSettingsFields } from '@/components/gameSettings'
import { resolveContestSettings } from '@/lib/gameSettings'
import { useContestsStore } from '@/stores'

const props = defineProps<{
  contest: Contest
}>()

const contestsStore = useContestsStore()

const stored = computed(() => resolveContestSettings(props.contest.settings))

/**
 * Ahead of the stored settings while a change is being saved: the next click on +/- counts from what
 * the field shows, so waiting for the database to answer would lose quick clicks.
 */
const shown = shallowRef(stored.value)
let pendingSaves = 0
let hasFailed = false

watch(stored, (settings) => {
  if (pendingSaves === 0)
    shown.value = settings
})

async function save(patch: ContestSettingsOverrides) {
  shown.value = {
    ...shown.value,
    ...patch,
  }
  pendingSaves++
  try {
    await contestsStore.updateSettings(props.contest.id, patch)
  }
  catch (err) {
    hasFailed = true
    toast.error(`Failed to save game settings: ${(err as Error).message}`)
  }
  finally {
    pendingSaves--
    if (pendingSaves === 0 && hasFailed) {
      hasFailed = false
      shown.value = stored.value
    }
  }
}
</script>

<template>
  <section class="rounded-lg border p-4">
    <h2 class="font-semibold">
      Game settings
    </h2>
    <p class="mt-1 mb-4 text-sm text-muted-foreground">
      Filled in when this contest is picked for a game. They can still be changed there.
    </p>
    <div class="
      grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-5
    "
    >
      <GameSettingsFields :settings="shown" show-category-limit @change="save" />
    </div>
  </section>
</template>
