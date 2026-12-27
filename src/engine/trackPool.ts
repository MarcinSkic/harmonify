import type { TrackPoolState } from './schemas'
import type { RandomSource } from './shuffle'
import { shuffle } from './shuffle'

export function createPool(trackIds: string[], random: RandomSource): TrackPoolState {
  return {
    availableTrackIds: shuffle(trackIds, random),
    playedTrackIds: [],
  }
}

/**
 * Deals the next track off the shuffled pool. Unlike `pickFromCategories`, this takes no minimum
 * distance rules and never will: random mode is played without a contest, and the spacing
 * rules live on the contest. The absence is deliberate, not a gap to fill.
 */
export function pickRandom(state: TrackPoolState): { trackId: string, newState: TrackPoolState } {
  if (state.availableTrackIds.length === 0) {
    throw new Error('Track pool is exhausted')
  }

  const [trackId, ...rest] = state.availableTrackIds

  return {
    trackId,
    newState: {
      availableTrackIds: rest,
      playedTrackIds: [...state.playedTrackIds, trackId],
    },
  }
}

export function isExhausted(state: TrackPoolState): boolean {
  return state.availableTrackIds.length === 0
}
