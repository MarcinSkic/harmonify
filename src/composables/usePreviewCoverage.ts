import type { Ref } from 'vue'
import { LinkPreviewService } from '@/services'
import { useLiveQuery } from './useLiveQuery'

export interface PreviewCoverage {
  total: number
  ready: number
  pending: number
  failed: number
}

/**
 * How far the cover previews for `urls` have got — live, because the count is made again whenever a
 * preview is fetched or fails.
 *
 * `pending` is what is left over — a URL with no row yet is the gap between `triggerForUrls` and
 * its write, so counting it as pending keeps the counter monotonic instead of flashing "0 of N"
 * before the records exist. Every `error` counts as failed, including the ones the queue will still
 * retry on its own: the count corrects itself live when a retry succeeds, and the alternative is
 * reverse-engineering the service's retry budget out of a stored record.
 *
 * Counted per distinct URL: two tracks sharing a cover are one fetch, so they must not read as two.
 */
export function usePreviewCoverage(urls: Ref<string[]>): Ref<PreviewCoverage> {
  return useLiveQuery<PreviewCoverage>(
    () => {
      const wanted = new Set(urls.value)
      const total = wanted.size
      if (total === 0)
        return null

      return next => LinkPreviewService.observeUrlsByStatus()(({ fetched, error }) => {
        const ready = fetched.filter(url => wanted.has(url)).length
        const failed = error.filter(url => wanted.has(url)).length
        next({
          total,
          ready,
          pending: total - ready - failed,
          failed,
        })
      })
    },
    {
      total: 0,
      ready: 0,
      pending: 0,
      failed: 0,
    },
    [urls],
  )
}
