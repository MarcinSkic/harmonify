import type { CategoryLimit } from './schemas'
import { roundCombinationKey } from './categoryPool'

/** What the limits need from a round already played: who picked, and which combination. */
export interface PickedRound {
  readonly currentTeamId?: string
  readonly categoryIds?: readonly string[]
  readonly skippedDimensionIds?: readonly string[]
}

/**
 * Whether the team has used up every combination that can still deal a track. Combinations with no
 * common track can never be played, so counting them (e.g. the product of the dimension sizes) would
 * never reset the `once` limit and leave the team with nothing to pick.
 */
function hasUsedEveryPlayable(used: Iterable<string>, playableKeys: string[]): boolean {
  const usedKeys = new Set(used)
  return playableKeys.every(key => usedKeys.has(key))
}

/**
 * The combination keys the team may not pick this round. Both limits work per combination, not per
 * category: under `no-streak` a team may keep a category as long as it changes another dimension,
 * and `80s+*` (genre left to chance) is a different combination than `80s+Drama`.
 *
 * A round without categories blocks nothing under `no-streak`: that is a host-forced track (nothing
 * skipped either) or a fully blind round (every dimension skipped), which the limits do not apply
 * to. Neither falls back to the team's earlier rounds.
 *
 * Either limit stops blocking as soon as it would leave the team nothing playable, a fully blind
 * round aside: under `no-streak` when the last combination is the only one that still has tracks,
 * under `once` when no unused one has any — also when that happened through other teams draining the
 * pools rather than through this team's own picks. A fully blind round is never recorded under `once`
 * (`recordOnceUsage` is not called for it), so it neither blocks nor is blocked.
 */
export function blockedCombinationKeys(
  limit: CategoryLimit,
  teamId: string,
  rounds: readonly PickedRound[],
  usedByTeams: Record<string, string[]> | undefined,
  playableKeys: string[],
): Set<string> {
  if (limit === 'no-streak') {
    const last = rounds.filter(round => round.currentTeamId === teamId).at(-1)
    const lastIds = last?.categoryIds ?? []
    if (lastIds.length === 0)
      return new Set()
    const lastKey = roundCombinationKey(lastIds, last?.skippedDimensionIds ?? [])
    return hasUsedEveryPlayable([lastKey], playableKeys)
      ? new Set()
      : new Set([lastKey])
  }

  if (limit === 'once') {
    const used = usedByTeams?.[teamId] ?? []
    return hasUsedEveryPlayable(used, playableKeys)
      ? new Set()
      : new Set(used)
  }

  return new Set()
}

/**
 * Records a combination under the `once` limit, starting over once every combination that can still
 * deal a track has been played — `playableKeys` is taken after the pick, from the updated pools, and
 * counts partially skipped combinations too. Not called for a fully blind round.
 */
export function recordOnceUsage(used: string[], key: string, playableKeys: string[]): string[] {
  const next = used.includes(key)
    ? used
    : [...used, key]
  return hasUsedEveryPlayable(next, playableKeys)
    ? []
    : next
}
