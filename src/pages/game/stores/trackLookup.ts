import type { FrozenNavidromeTrack } from '@/services/navidromeGameSource'
import { describeFrozenTrack, findFrozenTracks } from '@/engine'

/** `candidates` are human-readable labels (title — artist — album), not identifiers. */
export interface AmbiguousResult { type: 'ambiguous', candidates: string[] }

/** The one track of the game the host's text means, or why there is no such track. */
export function findTrackByText(
  gameTracks: FrozenNavidromeTrack[],
  input: string,
): { track: FrozenNavidromeTrack } | { failure: 'not-found' | AmbiguousResult } {
  const tracks = findFrozenTracks(gameTracks, input)
  if (tracks.length === 0)
    return { failure: 'not-found' }
  if (tracks.length > 1) {
    return {
      failure: {
        type: 'ambiguous',
        candidates: tracks.map(describeFrozenTrack),
      },
    }
  }
  return { track: tracks[0] }
}
