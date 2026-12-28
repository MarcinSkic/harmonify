import type { Ref, WatchSource } from 'vue'
import type { LiveQuery } from '@/repositories/types'
import { onScopeDispose, shallowRef, watch } from 'vue'

/**
 * Keeps a ref on the latest result of a live query. `source` is asked again when `deps` change, and
 * the previous value stays until the new query answers. A `null` source means there is nothing to
 * read, which puts the default value back.
 */
export function useLiveQuery<T>(
  source: () => LiveQuery<T> | null,
  defaultValue: T,
  deps?: WatchSource[],
): Ref<T> {
  const result = shallowRef<T>(defaultValue)
  let stop: (() => void) | null = null

  function start() {
    const query = source()
    if (!query) {
      result.value = defaultValue
      return
    }

    // A value of a replaced query would overwrite the answer of the current one, so it is dropped
    // here too, whatever the query does after it is stopped.
    let isStopped = false
    const unsubscribe = query((value) => {
      if (!isStopped)
        result.value = value
    })
    stop = () => {
      isStopped = true
      unsubscribe()
    }
  }

  function stopCurrent() {
    stop?.()
    stop = null
  }

  start()

  if (deps?.length) {
    watch(deps, () => {
      stopCurrent()
      start()
    })
  }

  onScopeDispose(stopCurrent)
  return result
}
