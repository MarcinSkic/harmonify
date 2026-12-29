<script setup lang="ts">
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import Switch from '@/components/ui/switch/Switch.vue'
import { useSettingsStore } from '@/stores'

defineProps<{
  asChild?: boolean
}>()

const settingsStore = useSettingsStore()
</script>

<template>
  <Sheet>
    <SheetTrigger :as-child="asChild">
      <slot />
    </SheetTrigger>
    <SheetContent>
      <SheetHeader>
        <SheetTitle>Settings</SheetTitle>
      </SheetHeader>
      <div class="mt-4 space-y-6">
        <div
          class="grid grid-cols-[min-content_minmax(0,1fr)] items-center gap-4"
        >
          <Label class="text-nowrap">Play animations</Label>
          <Switch v-model:model-value="settingsStore.playAnimations" />
        </div>
        <div
          class="grid grid-cols-[min-content_minmax(0,1fr)] items-center gap-4"
        >
          <Label class="text-nowrap">Display audio visualizer</Label>
          <Switch v-model:model-value="settingsStore.displayVisualizer" />
        </div>
        <div
          class="grid grid-cols-[min-content_minmax(0,1fr)] items-center gap-4"
        >
          <Label class="text-nowrap">Hide leaderboard</Label>
          <Switch v-model:model-value="settingsStore.hideScores" />
        </div>
        <div
          class="grid grid-cols-[min-content_minmax(0,1fr)] items-center gap-4"
        >
          <Label class="text-nowrap">Save game results</Label>
          <Switch v-model:model-value="settingsStore.defaultSaveGame" />
        </div>
      </div>
    </SheetContent>
  </Sheet>
</template>
