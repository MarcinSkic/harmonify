<script setup lang="ts">
import type { FieldMinDistance } from '@/db/schemas'
import { Pencil, X } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { useContestsStore } from '@/stores'

const props = defineProps<{
  contestId: string
  distances: FieldMinDistance[]
}>()

const emit = defineEmits<{
  edit: [distance: FieldMinDistance]
}>()

const contestsStore = useContestsStore()

async function remove(name: string) {
  const next = props.distances.filter(d => d.name !== name)
  try {
    await contestsStore.setMinDistances(props.contestId, next)
  }
  catch (err) {
    toast.error(`Failed to remove minimum distance: ${(err as Error).message}`)
  }
}
</script>

<template>
  <div class="flex flex-col gap-1">
    <div
      v-if="distances.length === 0"
      class="py-3 text-center text-sm text-muted-foreground"
    >
      No minimum distances in this contest.
    </div>
    <div
      v-for="distance in distances"
      :key="distance.name"
      class="
        flex items-center gap-2 rounded-md px-2 py-1.5
        hover:bg-muted/50
      "
    >
      <div class="min-w-0 flex-1 text-sm">
        <span class="font-medium">{{ distance.name }}</span>
        <span class="text-muted-foreground">
          — min {{ distance.distance }} {{ distance.distance === 1 ? 'round' : 'rounds' }}
        </span>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-7 shrink-0"
        :aria-label="`Edit ${distance.name}`"
        @click="emit('edit', distance)"
      >
        <Pencil class="size-3" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-7 shrink-0"
        :aria-label="`Remove ${distance.name}`"
        @click="remove(distance.name)"
      >
        <X class="size-3" />
      </Button>
    </div>
  </div>
</template>
