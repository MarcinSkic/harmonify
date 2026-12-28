import type { LiveQuery } from '@/repositories/types'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useLiveQuery } from '../useLiveQuery'

/** A source with no storage behind it: the test decides when it answers, also after it is stopped. */
function handMadeQuery() {
  let listener: ((value: string) => void) | null = null
  const stop = vi.fn()
  const query: LiveQuery<string> = (next) => {
    listener = next
    return stop
  }
  return {
    query,
    stop,
    emit: (value: string) => listener!(value),
  }
}

let scope = effectScope()

beforeEach(() => {
  scope = effectScope()
})

afterEach(() => {
  scope.stop()
})

describe('useLiveQuery', () => {
  it('should hold the default value until the first result, then follow the updates', () => {
    const { query, emit } = handMadeQuery()
    const result = scope.run(() => useLiveQuery(() => query, 'default'))!
    expect(result.value).toBe('default')

    emit('first')
    expect(result.value).toBe('first')

    emit('second')
    expect(result.value).toBe('second')
  })

  it('should take a result given already while subscribing', () => {
    const query: LiveQuery<string> = (next) => {
      next('at once')
      return () => {}
    }

    const result = scope.run(() => useLiveQuery(() => query, 'default'))!

    expect(result.value).toBe('at once')
  })

  it('should move to the new source when deps change, keeping the old value until it answers', async () => {
    const queries = {
      a: handMadeQuery(),
      b: handMadeQuery(),
    }
    const key = ref<'a' | 'b'>('a')
    const result = scope.run(() => useLiveQuery(() => queries[key.value].query, 'default', [key]))!
    queries.a.emit('from a')

    key.value = 'b'
    await nextTick()
    expect(queries.a.stop).toHaveBeenCalledTimes(1)
    expect(result.value).toBe('from a')

    queries.b.emit('from b')
    expect(result.value).toBe('from b')
    expect(queries.b.stop).not.toHaveBeenCalled()
  })

  it('should ignore a late value from the source it has left', async () => {
    const queries = {
      a: handMadeQuery(),
      b: handMadeQuery(),
    }
    const key = ref<'a' | 'b'>('a')
    const result = scope.run(() => useLiveQuery(() => queries[key.value].query, 'default', [key]))!

    key.value = 'b'
    await nextTick()
    queries.b.emit('from b')
    queries.a.emit('late from a')

    expect(result.value).toBe('from b')
  })

  it('should give the default value when there is nothing to read, and read again afterwards', async () => {
    const { query, stop, emit } = handMadeQuery()
    const isReading = ref(false)
    const result = scope.run(() => useLiveQuery(
      () => isReading.value
        ? query
        : null,
      'default',
      [isReading],
    ))!
    expect(result.value).toBe('default')

    isReading.value = true
    await nextTick()
    emit('read')
    expect(result.value).toBe('read')

    isReading.value = false
    await nextTick()
    expect(stop).toHaveBeenCalledTimes(1)
    expect(result.value).toBe('default')
  })

  it('should stop with its scope and not subscribe again', async () => {
    const { query, stop, emit } = handMadeQuery()
    const source = vi.fn(() => query)
    const key = ref(1)
    const result = scope.run(() => useLiveQuery(source, 'default', [key]))!
    emit('first')

    scope.stop()
    expect(stop).toHaveBeenCalledTimes(1)

    emit('late')
    key.value = 2
    await nextTick()
    expect(result.value).toBe('first')
    expect(source).toHaveBeenCalledTimes(1)
  })
})
