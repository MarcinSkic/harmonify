<script setup lang="ts">
import type { CategoryCoverage, CoverageReport, CoverageReportDimension } from '@/lib/categoryCoverage'
import type { NavidromeError } from '@/services/navidrome'
import { TriangleAlert } from '@lucide/vue'
import { computed } from 'vue'
import PointsDisplay from '@/components/PointsDisplay.vue'
import { Badge } from '@/components/ui/badge'

const props = defineProps<{
  /** `null` until a category set with at least one category is picked. */
  report: CoverageReport | null
  /** Navidrome answered for the songs but not for their tags — every category will come out empty. */
  tagsError: NavidromeError | null
}>()

// An expired session is the one tag failure the host can fix on the spot, so it is named as such
// instead of reading as a server fault (the connect dialog is opened for them by the store).
const tagsMessage = computed(() => {
  if (!props.tagsError)
    return ''

  return props.tagsError.kind === 'sessionExpired'
    ? 'The Navidrome session has expired — sign in again to fetch tags, or categories will stay empty.'
    : 'Could not fetch tags from Navidrome — categories will stay empty.'
})

const groups = computed<Array<CoverageReportDimension & { rows: CategoryCoverage[] }>>(() => {
  const report = props.report
  if (!report)
    return []
  return report.dimensions.map(dimension => ({
    ...dimension,
    rows: report.perCategory.filter(row => row.dimensionId === dimension.id),
  }))
})

// With a single dimension the header would only repeat the set, so the list looks as it always did.
const showDimensionNames = computed(() => groups.value.length > 1)

// What the category is worth picked on its own — with several dimensions the round's points also
// depend on the other picks, which the picker shows at play time.
function rowPoints(row: CategoryCoverage): number {
  return Math.round((props.report?.basePoints ?? 0) * row.multiplier)
}

/** Two decimals at most, without trailing zeros: ×1.12, ×1.5, ×1. */
function formatMultiplier(multiplier: number): string {
  return `×${Number(multiplier.toFixed(2))}`
}
</script>

<template>
  <div class="flex w-full flex-col gap-2 rounded-md border p-3">
    <p
      v-if="tagsMessage"
      class="flex items-start gap-1.5 text-sm text-destructive"
    >
      <TriangleAlert class="mt-0.5 size-4 shrink-0" />
      {{ tagsMessage }}
    </p>

    <p v-if="!report" class="text-sm text-muted-foreground">
      Pick a category set to see how many tracks qualify.
    </p>

    <template v-else>
      <section
        v-for="group in groups"
        :key="group.id"
        class="flex flex-col gap-1.5"
      >
        <h4
          v-if="showDimensionNames"
          class="text-xs font-semibold text-muted-foreground uppercase"
        >
          {{ group.name }}
        </h4>
        <p
          v-if="group.optional"
          class="text-xs text-muted-foreground"
        >
          Random:
          <template v-if="group.averageMultiplier !== null">
            avg {{ formatMultiplier(group.averageMultiplier) }},
          </template>
          pays {{ formatMultiplier(group.skipMultiplier) }}
        </p>
        <p
          v-if="group.rows.length === 0"
          class="text-sm text-destructive"
        >
          No categories — every dimension needs at least one.
        </p>
        <ul v-else class="flex flex-col gap-1.5">
          <li
            v-for="row in group.rows"
            :key="row.categoryId"
            class="flex items-center gap-2"
          >
            <span class="min-w-0 flex-1 truncate text-sm">{{ row.displayName }}</span>
            <Badge variant="secondary">
              <PointsDisplay :points="rowPoints(row)" icon-class="size-3" />
            </Badge>
            <span
              class="text-base font-bold tabular-nums"
              :class="row.tooFewForRounds ? 'text-destructive' : ''"
            >
              {{ row.count }}
            </span>
            <span class="w-12 shrink-0 text-xs text-muted-foreground">
              {{ row.count === 1 ? 'track' : 'tracks' }}
            </span>
          </li>
        </ul>
      </section>

      <p
        v-if="report.perCategory.some(row => row.tooFewForRounds)"
        class="flex items-start gap-1.5 text-xs text-destructive"
      >
        <TriangleAlert class="mt-0.5 size-3.5 shrink-0" />
        Highlighted categories hold fewer tracks than the planned number of rounds.
      </p>

      <div class="text-xs text-muted-foreground">
        <p v-if="showDimensionNames">
          {{ report.playable }} of {{ report.total }} tracks fit a category in every dimension
        </p>
        <p>{{ report.matchedByNone }} of {{ report.total }} tracks match no category</p>
        <p>
          {{ report.matchedByMultiple }} match more than one{{ showDimensionNames ? ' in the same dimension' : '' }}
        </p>
        <p>{{ report.total }} is the pool after value limits, not the raw source size.</p>
      </div>
    </template>
  </div>
</template>
