import type { Ref } from 'vue'
import type { Contest, LocalGameSettings } from '@/db/schemas'
import type { CategoryDimension, FieldLimitation } from '@/engine'
import type { NavidromeError } from '@/services/navidrome'
import type { FrozenNavidromeTrack, NavidromeGameSourceRef } from '@/services/navidromeGameSource'
import { watchDebounced } from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import { usePreviewCoverage } from '@/composables/usePreviewCoverage'
import { buildCoverageReport, prepareGamePool } from '@/engine'
import { LinkPreviewService, NavidromeGameSourceService } from '@/services'
import { useNavidromeStore } from '@/stores'

/** The tracks a game can deal from the picked sources, and what the setup form shows about them. */
export function useGamePool(
  selectedSources: Ref<NavidromeGameSourceRef[]>,
  settings: Ref<LocalGameSettings>,
  selectedContest: Ref<Contest | undefined>,
) {
  const navidromeStore = useNavidromeStore()

  // Raw, pre-limits pool from the selected sources (dedup by overlay-disabled tracks still applies —
  // those never existed as far as the game is concerned). Debounced because materializePool re-fetches
  // every selected source from scratch — without it, picking sources one after another would refetch
  // already-fetched ones on every single click (O(n^2) requests).
  const pool = ref<FrozenNavidromeTrack[]>([])
  const tagsError = ref<NavidromeError | null>(null)
  const poolUnavailable = ref(false)
  let poolPreviewRequest = 0

  // True the instant sources change, false only once the debounced materialization below actually
  // lands. Without this gate, "Play!" could freeze whatever stale `limitedPool` happens to be sitting
  // around while a fresher fetch is still in flight.
  const poolPending = ref(false)
  watch(selectedSources, () => {
    poolPending.value = true
  }, { immediate: true })

  async function materializePreview(sources: NavidromeGameSourceRef[]): Promise<void> {
    const request = ++poolPreviewRequest

    if (sources.length === 0) {
      pool.value = []
      tagsError.value = null
      poolUnavailable.value = false
      poolPending.value = false
      return
    }

    try {
      const materialized = await NavidromeGameSourceService.materializePool(sources)
      if (request !== poolPreviewRequest)
        return
      pool.value = materialized.tracks
      tagsError.value = materialized.tagsError
      poolUnavailable.value = false
      // A JWT that died while the never-expiring Subsonic pair kept the badge green surfaces here
      // first: without this the report would blame Navidrome for what one re-login fixes.
      navidromeStore.reportSessionError(materialized.tagsError)
    }
    catch (error) {
      if (request !== poolPreviewRequest)
        return
      // The report must not present zeros as facts when the fetch itself failed.
      pool.value = []
      tagsError.value = null
      poolUnavailable.value = true
      // The Subsonic side can lose its credentials too (a password changed on the server), and that
      // is the same dead end: a badge that keeps saying "connected" and no way back in.
      navidromeStore.reportSessionError(error)
    }
    finally {
      if (request === poolPreviewRequest)
        poolPending.value = false
    }
  }

  watchDebounced(selectedSources, materializePreview, { immediate: true, debounce: 500 })

  // A re-login is what the tags were waiting for, and nothing else refetches them: the sources did not
  // change, so the watcher above stays silent and the report would keep showing empty categories. The
  // status goes 'expired' → 'connecting' → 'connected', so the previous value says nothing useful —
  // what matters is that the last materialization came back incomplete.
  watch(() => navidromeStore.status, (status) => {
    if (status !== 'connected' || (!tagsError.value && !poolUnavailable.value) || selectedSources.value.length === 0)
      return

    poolPending.value = true
    materializePreview(selectedSources.value)
  })

  const poolBeforeLimits = computed(() => pool.value.length)

  const isCategoryMode = computed(() => settings.value.gameMode === 'category')

  // Random mode carries no contest — gated on the mode, not just on `contestId`, because a
  // contest picked before switching to Random must stop cutting the pool the moment it does.
  const activeLimitations = computed<FieldLimitation[]>(() =>
    isCategoryMode.value
      ? (selectedContest.value?.valueLimitations ?? [])
      : [],
  )

  // `ref` + `watch`, not `computed`: every `prepareGamePool` call draws a new cut, so it must run
  // once per change of input and stay stable across re-reads. The number of rounds is not an input: it
  // only feeds the coverage report below, computed from the finished pool.
  const limitedPool = ref<FrozenNavidromeTrack[]>([])
  watch([pool, activeLimitations], ([currentPool, limitations]) => {
    limitedPool.value = prepareGamePool(currentPool, limitations, Math.random)
  }, { immediate: true })

  // Mirrors what createNavidromeGame will actually pool at start, so the round count shown next to
  // "Rounds" is not a lie, and so the coverage report is computed on exactly those field bags.
  const totalTracks = computed(() => limitedPool.value.length)

  // Built on `limitedPool`, like the coverage report: the counter must speak about the tracks a game
  // can actually deal, not about ones the value limits already cut.
  const previewUrls = computed(() => [
    ...new Set(
      limitedPool.value
        .map(track => track.previewImageUrl)
        .filter((url): url is string => url !== undefined && url !== ''),
    ),
  ])

  const previewCoverage = usePreviewCoverage(previewUrls)

  // Fire-and-forget, and debounced for the same reason the pool materialization is: `limitedPool` is
  // re-shuffled on every change of the limits, and each run walks the URLs one `get` at a time.
  // Failures are logged rather than surfaced — the counter below already says what is missing.
  watchDebounced(previewUrls, (urls) => {
    if (urls.length === 0)
      return

    LinkPreviewService.triggerForUrls(urls).catch((error) => {
      console.error('Failed to queue cover previews for the selected pool', error)
    })
  }, { immediate: true, debounce: 500 })

  // Feeds both the coverage report and the game: the engine needs each category's `match` to build
  // the pool and its `multiplier` to freeze the points.
  const selectedDimensions = computed<CategoryDimension[]>(() => selectedContest.value?.dimensions ?? [])

  const hasSelectedCategories = computed(() =>
    selectedDimensions.value.some(dimension => dimension.categories.length > 0),
  )

  // Recomputed locally from the already-materialized, already-limited pool — changing the contest or the
  // round count costs no network traffic, so this needs no debounce of its own. Built on `limitedPool`
  // rather than `pool`: coverage counts what a game can actually deal.
  const coverageReport = computed(() =>
    !hasSelectedCategories.value || !selectedContest.value
      ? null
      : buildCoverageReport(
          limitedPool.value,
          selectedDimensions.value,
          selectedContest.value.basePoints,
          settings.value.maxRounds,
        ),
  )

  return {
    tagsError,
    poolUnavailable,
    poolPending,
    poolBeforeLimits,
    isCategoryMode,
    limitedPool,
    totalTracks,
    previewCoverage,
    selectedDimensions,
    hasSelectedCategories,
    coverageReport,
  }
}
