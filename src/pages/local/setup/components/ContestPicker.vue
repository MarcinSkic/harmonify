<script setup lang="ts">
import type { FieldLimitation } from '@/db/schemas'
import { computed } from 'vue'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useContestsStore } from '@/stores'

defineProps<{
  /** The id of the select, for its label. */
  id: string
}>()

const contestId = defineModel<string | null>({ required: true })

const contestsStore = useContestsStore()

const contests = computed(() => contestsStore.contests.map(contest => ({
  id: contest.id,
  name: contest.name,
  size: contest.dimensions.flatMap(dimension => dimension.categories).length,
})))

/** "work ≤3, grouping ≤1" — every `selfLimit` and every `otherValuesLimit` pair, flattened in order. */
function describeLimitations(limitations: FieldLimitation[]): string {
  const parts: string[] = []
  for (const limitation of limitations) {
    if (limitation.selfLimit !== undefined)
      parts.push(`${limitation.name} ≤${limitation.selfLimit}`)
    for (const pair of limitation.otherValuesLimit ?? [])
      parts.push(`${pair.name} ≤${pair.limit}`)
  }
  return parts.join(', ')
}

// So the host sees what trims the pool without leaving setup to check the library.
const limitationsCaption = computed(() => {
  const contest = contestsStore.contests.find(s => s.id === contestId.value)
  const description = describeLimitations(contest?.valueLimitations ?? [])
  return description === ''
    ? null
    : `Trims the pool: ${description}`
})
</script>

<template>
  <div class="flex w-full flex-col gap-1">
    <Select
      :model-value="contestId ?? ''"
      :disabled="contests.length === 0"
      @update:model-value="(value) => contestId = (value as string) || null"
    >
      <SelectTrigger :id="id" class="w-full">
        <SelectValue placeholder="Select a contest" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectItem v-for="contest in contests" :key="contest.id" :value="contest.id">
            {{ contest.name }} ({{ contest.size }})
          </SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
    <p v-if="contests.length === 0" class="text-sm text-muted-foreground">
      No contests yet — create one in Contests.
    </p>
    <p v-else-if="limitationsCaption" class="text-xs text-muted-foreground">
      {{ limitationsCaption }}
    </p>
  </div>
</template>
