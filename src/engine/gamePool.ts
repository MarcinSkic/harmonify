import type { FieldLimitation } from './schemas'
import type { RandomSource } from './shuffle'
import type { LimitedTrack } from './valuesLimitations'
import { shuffle } from './shuffle'
import { applyValuesLimitations } from './valuesLimitations'

/**
 * The tracks a game is played with: the pool trimmed by the value limitations.
 *
 * Shuffled first, because the cut depends on the order — `applyValuesLimitations` admits whoever
 * comes first, so an unshuffled pool would let the same tracks through in every game.
 *
 * Every call cuts anew. The caller runs it once per change of the tracks or the limitations and
 * keeps the result, so that what it shows before the game is what gets played.
 */
export function prepareGamePool<TTrack extends LimitedTrack>(
  tracks: TTrack[],
  limitations: FieldLimitation[],
  random: RandomSource,
): TTrack[] {
  return applyValuesLimitations(shuffle(tracks, random), limitations).admitted
}
