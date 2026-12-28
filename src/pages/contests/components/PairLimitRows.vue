<script setup lang="ts">
import type { PairRow } from './valueLimitationForm'
import type { MultiValueMode } from '@/engine'
import { Plus, X } from '@lucide/vue'
import SuggestInput from '@/components/SuggestInput.vue'
import { Button } from '@/components/ui/button'
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/ui/number-field'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

defineProps<{
  fieldSuggestions: string[]
}>()

const pairs = defineModel<PairRow[]>({ required: true })

function addPairRow() {
  pairs.value = [
    ...pairs.value,
    { name: '', limit: null, multiValue: 'all' },
  ]
}

function removePairRow(index: number) {
  pairs.value = pairs.value.filter((_, i) => i !== index)
}
</script>

<template>
  <div v-for="(pair, index) in pairs" :key="index" class="
    flex items-center gap-2
  "
  >
    <SuggestInput
      v-model="pair.name"
      :suggestions="fieldSuggestions"
      placeholder="Field"
      class="min-w-0 flex-1"
    />
    <NumberField
      :model-value="pair.limit ?? undefined"
      :min="0"
      class="w-28 shrink-0"
      @update:model-value="(v) => (pair.limit = typeof v === 'number' && !Number.isNaN(v) ? v : null)"
    >
      <NumberFieldContent>
        <NumberFieldDecrement />
        <NumberFieldInput placeholder="Limit" />
        <NumberFieldIncrement />
      </NumberFieldContent>
    </NumberField>
    <ToggleGroup
      type="single"
      class="shrink-0"
      :model-value="pair.multiValue"
      @update:model-value="(v) => v && (pair.multiValue = v as MultiValueMode)"
    >
      <ToggleGroupItem value="all">
        all
      </ToggleGroupItem>
      <ToggleGroupItem value="first">
        first
      </ToggleGroupItem>
    </ToggleGroup>
    <Button
      type="button"
      variant="ghost"
      size="icon"
      class="size-9 shrink-0"
      @click="removePairRow(index)"
    >
      <X class="size-4" />
    </Button>
  </div>

  <Button type="button" variant="outline" size="sm" class="w-fit gap-1.5" @click="addPairRow">
    <Plus class="size-4" />
    Add pair limit
  </Button>
</template>
