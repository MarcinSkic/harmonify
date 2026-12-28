import type { LiveQuery } from '../types'
import { liveQuery } from 'dexie'

/**
 * Dexie watches what `querier` reads, so it has to read through `db`, and all of it on every run.
 *
 * A querier that awaits anything but a Dexie call before a read must itself be an `async` function,
 * not an arrow returning the promise of one: Dexie checks for that, and otherwise loses track at
 * that await, so changes to what is read after it go unnoticed.
 */
export function toLiveQuery<T>(querier: () => T | Promise<T>): LiveQuery<T> {
  return (next) => {
    const subscription = liveQuery(querier).subscribe({ next })
    return () => subscription.unsubscribe()
  }
}
