import { vi } from 'vitest'

/**
 * Waits for what the user would see or the database would hold. Dexie writes and the `liveQuery`
 * that follows them take as long as the machine makes them take, so no fixed delay is ever right.
 */
export function eventually<T>(check: () => T | Promise<T>): Promise<T> {
  return vi.waitFor(check, { timeout: 4000, interval: 10 })
}
