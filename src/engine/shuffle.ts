/**
 * Where the engine gets chance from: a number from 0 (inclusive) to 1 (exclusive) per call, like
 * `Math.random`. Always handed in by the caller, so that a seeded source replays a game exactly.
 */
export type RandomSource = () => number

/**
 * Fisher–Yates shuffle. Returns a new array in random order; leaves the input untouched.
 * Shared by the track and category pools and `LocalSetupView.vue` (order fed into
 * `applyValuesLimitations`, whose cut depends on input order).
 *
 * The algorithm and the order it draws numbers in — one per position, from the last down to the
 * second — are fixed: specs with a seeded source, and a later port of the engine, rely on the same
 * numbers giving the same order.
 */
export function shuffle<T>(items: T[], random: RandomSource): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
