<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import type { ContestSettings, ContestSettingsOverrides } from '@/db/schemas'
import type { CategoryLimit } from '@/engine'
import { Infinity as InfinityIcon, RotateCcw, Shuffle, Star } from '@lucide/vue'
import { useId } from 'vue'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import RandomStartRangeSlider from './RandomStartRangeSlider.vue'
import SettingField from './SettingField.vue'
import SettingNumberField from './SettingNumberField.vue'

/**
 * The settings a contest can carry, edited on its page and before a game. Renders bare fields, for
 * the parent to lay out in a grid of its own.
 */
const props = defineProps<{
  settings: ContestSettings
  showCategoryLimit: boolean
  /** The settings to mark as changed from the contest's own. */
  changed?: Array<keyof ContestSettings>
  /** Goes to every field. */
  fieldClass?: HTMLAttributes['class']
}>()

const emit = defineEmits<{
  /** Names only the setting that changed. */
  change: [patch: ContestSettingsOverrides]
}>()

const id = useId()

const CATEGORY_LIMITS = [
  { value: 'none', label: 'No limits', icon: InfinityIcon },
  { value: 'no-streak', label: 'No streak', icon: Shuffle },
  { value: 'once', label: 'Once each', icon: RotateCcw },
] as const

const TRACK_STARTS = [
  { value: 'beginning', label: 'From start' },
  { value: 'random', label: 'Random' },
] as const

function toggleRoundLimit() {
  emit('change', {
    maxRounds: props.settings.maxRounds === null
      ? 10
      : null,
  })
}
</script>

<template>
  <SettingField
    v-slot="{ describedBy }"
    label="Rounds"
    :changed="changed?.includes('maxRounds')"
    :for="settings.maxRounds === null ? undefined : `${id}-rounds`"
    :class="fieldClass"
  >
    <div
      class="
        flex w-full items-center gap-2
        sm:w-64
        lg:w-full
      "
    >
      <SettingNumberField
        v-if="settings.maxRounds !== null"
        :id="`${id}-rounds`"
        :described-by="describedBy"
        name="rounds"
        :value="settings.maxRounds"
        :min="1"
        class="flex-1"
        @change="emit('change', { maxRounds: $event })"
      >
        <template v-if="$slots['rounds-addon']" #addon>
          <slot name="rounds-addon" />
        </template>
      </SettingNumberField>
      <span v-else class="flex-1 text-sm text-muted-foreground">Until pool exhausted</span>
      <Button
        :variant="settings.maxRounds === null ? 'default' : 'outline'"
        size="icon"
        type="button"
        aria-label="No round limit"
        :aria-describedby="describedBy"
        :aria-pressed="settings.maxRounds === null"
        @click="toggleRoundLimit"
      >
        <InfinityIcon class="size-4" />
      </Button>
    </div>
  </SettingField>

  <slot name="after-rounds" />

  <SettingField
    v-slot="{ describedBy }"
    label="Track duration"
    :for="`${id}-track-duration`"
    :changed="changed?.includes('trackDuration')"
    :class="fieldClass"
  >
    <SettingNumberField
      :id="`${id}-track-duration`"
      :described-by="describedBy"
      name="track duration"
      :value="settings.trackDuration"
      :min="1"
      :max="30"
      class="
        w-full
        sm:w-40
        lg:w-full
      "
      @change="emit('change', { trackDuration: $event })"
    >
      <template #addon>
        s
      </template>
    </SettingNumberField>
  </SettingField>

  <SettingField
    v-if="showCategoryLimit"
    v-slot="{ describedBy }"
    label="Category limits"
    :changed="changed?.includes('categoryLimit')"
    :label-id="`${id}-category-limit`"
    :class="fieldClass"
  >
    <!-- Three labels with icons fit in the narrow column of the setup screen only when smaller. -->
    <div class="@container w-full">
      <ToggleGroup
        type="single"
        class="w-full"
        :aria-labelledby="`${id}-category-limit`"
        :aria-describedby="describedBy"
        :model-value="settings.categoryLimit"
        @update:model-value="(value) => value && emit('change', { categoryLimit: value as CategoryLimit })"
      >
        <ToggleGroupItem
          v-for="{ value, label, icon } in CATEGORY_LIMITS"
          :key="value"
          :value="value"
          class="
            flex-auto gap-1 px-1.5 text-xs whitespace-nowrap
            data-[state=on]:bg-primary data-[state=on]:text-primary-foreground
            @2xs:text-sm
          "
        >
          <component :is="icon" class="size-4" /> {{ label }}
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  </SettingField>

  <SettingField
    v-slot="{ describedBy }"
    label="Track start"
    :label-id="`${id}-track-start`"
    :changed="changed?.includes('trackStartMode')"
    :class="fieldClass"
  >
    <div role="group" :aria-labelledby="`${id}-track-start`" :aria-describedby="describedBy" class="
      flex w-full gap-2
    "
    >
      <Button
        v-for="{ value, label } in TRACK_STARTS"
        :key="value"
        type="button"
        class="flex-1"
        :variant="settings.trackStartMode === value ? 'default' : 'outline'"
        :aria-pressed="settings.trackStartMode === value"
        @click="settings.trackStartMode !== value && emit('change', { trackStartMode: value })"
      >
        {{ label }}
      </Button>
    </div>
  </SettingField>

  <SettingField
    v-if="settings.trackStartMode === 'random'"
    v-slot="{ describedBy }"
    label="Random start range"
    :changed="changed?.includes('randomStartRange')"
    :label-id="`${id}-random-start-range`"
    :class="fieldClass"
  >
    <RandomStartRangeSlider
      :labelled-by="`${id}-random-start-range`"
      :described-by="describedBy"
      :range="settings.randomStartRange"
      @change="emit('change', { randomStartRange: $event })"
    />
  </SettingField>

  <SettingField
    v-slot="{ describedBy }"
    label="Partial points (bonus)"
    :for="`${id}-partial-points`"
    :changed="changed?.includes('partialPoints')"
    :class="fieldClass"
  >
    <SettingNumberField
      :id="`${id}-partial-points`"
      :described-by="describedBy"
      name="partial points"
      :value="settings.partialPoints"
      :min="0"
      class="
        w-full
        sm:w-40
        lg:w-full
      "
      @change="emit('change', { partialPoints: $event })"
    >
      <template #addon>
        <Star class="size-4" />
      </template>
    </SettingNumberField>
  </SettingField>

  <SettingField
    v-slot="{ describedBy }"
    label="Leaderboard duration"
    :for="`${id}-leaderboard-duration`"
    :changed="changed?.includes('breakDurationBetweenRounds')"
    :class="fieldClass"
  >
    <SettingNumberField
      :id="`${id}-leaderboard-duration`"
      :described-by="describedBy"
      name="leaderboard duration"
      :value="settings.breakDurationBetweenRounds"
      :min="1"
      class="
        w-full
        sm:w-40
        lg:w-full
      "
      @change="emit('change', { breakDurationBetweenRounds: $event })"
    >
      <template #addon>
        s
      </template>
    </SettingNumberField>
  </SettingField>

  <SettingField
    v-slot="{ describedBy }"
    label="Override track range"
    :for="`${id}-override-track-range`"
    :changed="changed?.includes('overridePlaybackRange')"
    :class="fieldClass"
  >
    <Switch
      :id="`${id}-override-track-range`"
      :aria-describedby="describedBy"
      :model-value="settings.overridePlaybackRange"
      @update:model-value="emit('change', { overridePlaybackRange: $event })"
    />
  </SettingField>

  <SettingField
    v-slot="{ describedBy }"
    label="Show track categories"
    :for="`${id}-show-track-categories`"
    :changed="changed?.includes('showTrackCategories')"
    :class="fieldClass"
  >
    <Switch
      :id="`${id}-show-track-categories`"
      :aria-describedby="describedBy"
      :model-value="settings.showTrackCategories"
      @update:model-value="emit('change', { showTrackCategories: $event })"
    />
  </SettingField>
</template>
