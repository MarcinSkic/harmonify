/**
 * A read that stays up to date: calls `next` with the first result, and again after every change that
 * affects it. Returns the function that stops it, after which `next` is never called.
 *
 * A failed read is not reported: whoever listens keeps the last value it got.
 */
export type LiveQuery<T> = (next: (value: T) => void) => () => void
