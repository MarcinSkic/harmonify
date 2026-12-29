<script setup lang="ts">
import type { HostSettings } from '../useSetupSettings'
import type { PreviewCoverage } from '@/composables/usePreviewCoverage'
import type { ContestSettings, ContestSettingsOverrides, LocalGameSettings } from '@/db/schemas'
import type { CoverageReport as CoverageReportData } from '@/engine'
import type { NavidromeError } from '@/services/navidrome'
import { Slash, Star, TriangleAlert } from '@lucide/vue'
import { useId } from 'vue'
import { GameSettingsFields, SettingField, SettingNumberField } from '@/components/gameSettings'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import ContestPicker from './ContestPicker.vue'
import ContestSettingsStatus from './ContestSettingsStatus.vue'
import CoverageReport from './CoverageReport.vue'

defineProps<{
  settings: LocalGameSettings
  /** Shows the settings only a game in a room has. */
  inRoom?: boolean
  /** Whether the picked contest exists: `contestId` may outlive it, deleted in another tab. */
  hasContest: boolean
  /** The settings that differ from the contest's own. */
  changedSettings: Array<keyof ContestSettings>
  totalTracks: number
  /** Pool size before `valueLimitations` trims it — same as `totalTracks` when no limits apply. */
  poolBeforeLimits: number
  coverageReport: CoverageReportData | null
  /** The failure that left the field bags empty, `null` when tags came through. */
  tagsError: NavidromeError | null
  poolUnavailable: boolean
  /** Cover preview progress for the pool — reported in both game modes, unlike `coverageReport`. */
  previewCoverage: PreviewCoverage
}>()

const emit = defineEmits<{
  /** A setting a contest can carry. */
  change: [patch: ContestSettingsOverrides]
  changeHostSettings: [patch: Partial<HostSettings>]
  resetToContest: []
}>()

const contestId = defineModel<string | null>('contestId', { required: true })

const id = useId()

/** Hands the label and the control over to the grid of this form, one next to the other on a tablet. */
const FIELD_CLASS = 'contents *:last:mb-2'
</script>

<template>
  <div
    class="
      grid h-full auto-rows-min items-start gap-2 overflow-y-auto rounded-lg
      border px-5 py-4
    "
  >
    <h2
      class="
        mb-2 text-center text-xl font-bold
        lg:text-3xl
      "
    >
      Game settings
    </h2>
    <div
      class="
        grid grid-cols-1 items-center justify-start justify-items-start gap-y-1
        sm:grid-cols-[minmax(0,1fr)_auto]
        lg:grid-cols-1
      "
    >
      <SettingField label="Game mode" :label-id="`${id}-game-mode`" :class="FIELD_CLASS">
        <div role="group" :aria-labelledby="`${id}-game-mode`" class="
          flex w-full gap-2
        "
        >
          <Button
            type="button"
            class="flex-1"
            :variant="settings.gameMode === 'random' ? 'default' : 'outline'"
            :aria-pressed="settings.gameMode === 'random'"
            @click="emit('changeHostSettings', { gameMode: 'random' })"
          >
            Random
          </Button>
          <Button
            type="button"
            class="flex-1"
            :variant="settings.gameMode === 'category' ? 'default' : 'outline'"
            :aria-pressed="settings.gameMode === 'category'"
            @click="emit('changeHostSettings', { gameMode: 'category' })"
          >
            Categories
          </Button>
        </div>
      </SettingField>

      <SettingField
        v-if="settings.gameMode === 'random'"
        label="Standard points"
        :for="`${id}-standard-points`"
        :class="FIELD_CLASS"
      >
        <SettingNumberField
          :id="`${id}-standard-points`"
          name="standard points"
          :value="settings.standardPoints"
          :min="1"
          class="
            w-full
            sm:w-40
            lg:w-full
          "
          @change="emit('changeHostSettings', { standardPoints: $event })"
        >
          <template #addon>
            <Star class="size-4" />
          </template>
        </SettingNumberField>
      </SettingField>

      <template v-else>
        <SettingField label="Contest" :for="`${id}-contest`" :class="FIELD_CLASS">
          <div class="
            flex w-full flex-col gap-1
            sm:w-56
            lg:w-full
          "
          >
            <ContestPicker :id="`${id}-contest`" v-model="contestId" />
            <ContestSettingsStatus
              v-if="hasContest"
              :changed-count="changedSettings.length"
              @reset="emit('resetToContest')"
            />
          </div>
        </SettingField>

        <SettingField label="Coverage" :class="FIELD_CLASS">
          <CoverageReport
            :report="coverageReport"
            :tags-error="tagsError"
            class="
              sm:col-span-2
              lg:col-span-1
            "
          />
        </SettingField>
      </template>

      <GameSettingsFields
        :settings="settings"
        :show-category-limit="settings.gameMode === 'category'"
        :field-class="FIELD_CLASS"
        :changed="changedSettings"
        @change="emit('change', $event)"
      >
        <template #rounds-addon>
          <Slash class="-ml-3 size-5 rotate-[-32deg]" />
          <span class="mr-1 text-nowrap">{{ totalTracks }} tracks</span>
        </template>

        <template #after-rounds>
          <p
            v-if="poolBeforeLimits > totalTracks"
            class="
              -mt-1 mb-2 text-xs text-muted-foreground
              sm:col-span-2
              lg:col-span-1
            "
          >
            {{ poolBeforeLimits }} → {{ totalTracks }} tracks after value limits
          </p>

          <p
            v-if="poolBeforeLimits > 0 && settings.maxRounds !== null && totalTracks < settings.maxRounds"
            class="
              mb-2 flex items-start gap-1.5 text-xs text-destructive
              sm:col-span-2
              lg:col-span-1
            "
          >
            <TriangleAlert class="mt-0.5 size-3.5 shrink-0" />
            Pool holds fewer tracks than the planned number of rounds.
          </p>

          <p
            v-if="poolUnavailable"
            class="
              mb-2 flex items-start gap-1.5 text-sm text-destructive
              sm:col-span-2
              lg:col-span-1
            "
          >
            <TriangleAlert class="mt-0.5 size-4 shrink-0" />
            Could not load the selected sources from Navidrome.
          </p>

          <p
            v-if="previewCoverage.pending > 0"
            class="
              mb-2 text-xs text-muted-foreground
              sm:col-span-2
              lg:col-span-1
            "
          >
            Fetching cover previews… {{ previewCoverage.ready }} of {{ previewCoverage.total }} ready
          </p>

          <p
            v-if="previewCoverage.failed > 0"
            class="
              mb-2 flex items-start gap-1.5 text-xs text-destructive
              sm:col-span-2
              lg:col-span-1
            "
          >
            <TriangleAlert class="mt-0.5 size-3.5 shrink-0" />
            Could not fetch {{ previewCoverage.failed }} of {{ previewCoverage.total }} cover previews —
            those tracks will fall back to the album cover, fix their URLs on the Navidrome screen.
          </p>
        </template>
      </GameSettingsFields>

      <div
        class="contents"
        :role="settings.gameMode === 'category' ? 'group' : undefined"
        :aria-labelledby="settings.gameMode === 'category' ? `${id}-host` : undefined"
      >
        <p
          v-if="settings.gameMode === 'category'"
          :id="`${id}-host`"
          class="
            my-2 w-full border-t pt-4 text-sm text-muted-foreground
            sm:col-span-2
            lg:col-span-1
          "
        >
          Chosen by the host, not part of a contest
        </p>

        <template v-if="inRoom">
          <SettingField label="Players answer on their devices" :for="`${id}-answers-on-devices`" :class="FIELD_CLASS">
            <Switch
              :id="`${id}-answers-on-devices`"
              :model-value="settings.answersOnDevices"
              @update:model-value="emit('changeHostSettings', { answersOnDevices: $event })"
            />
          </SettingField>

          <SettingField
            v-if="settings.outOfTurnPercent !== undefined"
            label="Points out of turn"
            :for="`${id}-out-of-turn`"
            :class="FIELD_CLASS"
          >
            <SettingNumberField
              :id="`${id}-out-of-turn`"
              name="points out of turn"
              :value="settings.outOfTurnPercent"
              :min="1"
              :max="100"
              class="
                w-full
                sm:w-40
                lg:w-full
              "
              @change="emit('changeHostSettings', { outOfTurnPercent: $event })"
            >
              <template #addon>
                %
              </template>
            </SettingNumberField>
          </SettingField>
        </template>

        <SettingField label="Host sees answer" :for="`${id}-host-sees-answer`" :class="FIELD_CLASS">
          <Switch
            :id="`${id}-host-sees-answer`"
            :model-value="settings.hostSeesAnswer"
            @update:model-value="emit('changeHostSettings', { hostSeesAnswer: $event })"
          />
        </SettingField>

        <SettingField label="Save game results" :for="`${id}-save-game`" :class="FIELD_CLASS">
          <Switch
            :id="`${id}-save-game`"
            :model-value="settings.saveGame"
            @update:model-value="emit('changeHostSettings', { saveGame: $event })"
          />
        </SettingField>
      </div>
    </div>
  </div>
</template>
