<script setup lang="ts">
import type { Contest } from '@/db/schemas'
import type { FieldLimitation, FieldMinDistance } from '@/engine'
import { Plus } from '@lucide/vue'
import { ref, shallowRef } from 'vue'
import { Button } from '@/components/ui/button'
import MinDistanceEditDialog from './MinDistanceEditDialog.vue'
import MinDistanceList from './MinDistanceList.vue'
import ValueLimitationEditDialog from './ValueLimitationEditDialog.vue'
import ValueLimitationList from './ValueLimitationList.vue'

defineProps<{
  contest: Contest
}>()

const limitDialogOpen = ref(false)
const editingLimitation = shallowRef<FieldLimitation | null>(null)

function openLimitation(limitation: FieldLimitation | null) {
  editingLimitation.value = limitation
  limitDialogOpen.value = true
}

const distanceDialogOpen = ref(false)
const editingDistance = shallowRef<FieldMinDistance | null>(null)

function openDistance(distance: FieldMinDistance | null) {
  editingDistance.value = distance
  distanceDialogOpen.value = true
}
</script>

<template>
  <div class="flex flex-wrap gap-4">
    <section class="min-w-0 flex-[1_1_320px] rounded-lg border p-4">
      <div class="mb-2 flex items-center justify-between gap-2">
        <h2 class="font-semibold">
          Value limits
        </h2>
        <Button type="button" variant="ghost" @click="openLimitation(null)">
          <Plus />
          Add limit
        </Button>
      </div>
      <ValueLimitationList
        :contest-id="contest.id"
        :limitations="contest.valueLimitations"
        @edit="openLimitation"
      />
      <ValueLimitationEditDialog
        v-model:open="limitDialogOpen"
        :contest="contest"
        :limitation="editingLimitation"
      />
    </section>

    <section class="min-w-0 flex-[1_1_320px] rounded-lg border p-4">
      <div class="mb-2 flex items-center justify-between gap-2">
        <h2 class="font-semibold">
          Minimum distance
        </h2>
        <Button type="button" variant="ghost" @click="openDistance(null)">
          <Plus />
          Add distance
        </Button>
      </div>
      <MinDistanceList
        :contest-id="contest.id"
        :distances="contest.minDistances"
        @edit="openDistance"
      />
      <MinDistanceEditDialog
        v-model:open="distanceDialogOpen"
        :contest="contest"
        :min-distance="editingDistance"
      />
    </section>
  </div>
</template>
