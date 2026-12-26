import type { MaybeRefOrGetter } from 'vue'
import { computed, ref, toValue, watch } from 'vue'
import { NavidromeService } from '@/services'

/**
 * Resolves a saved Navidrome cover id into a URL for the current session. The URL carries the
 * user's credentials, so it must only ever reach an `<img>` — never the database or an export.
 *
 * `coverUrl` is undefined whenever there is nothing to show: no id, no session, or an image that
 * failed to load (bind `handleCoverError` to `@error`).
 */
export function useCoverArt(coverArt: MaybeRefOrGetter<string | undefined>, size?: number) {
  const url = computed(() => {
    const id = toValue(coverArt)
    return id && NavidromeService.getSession()
      ? NavidromeService.getCoverArtUrl(id, size)
      : undefined
  })

  const hasFailed = ref(false)
  watch(url, () => {
    hasFailed.value = false
  })

  const coverUrl = computed(() => hasFailed.value
    ? undefined
    : url.value)

  function handleCoverError() {
    hasFailed.value = true
  }

  return { coverUrl, handleCoverError }
}
