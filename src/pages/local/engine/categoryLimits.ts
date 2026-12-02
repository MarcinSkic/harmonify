import type { CategoryLimit, RoundResult } from '@/db/schemas'
import { combinationKey } from '@/pages/local/engine/categoryPool'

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
 * category: under `no-streak` a team may keep a category as long as it changes another dimension.
 * A round without categories (a host-forced track) blocks nothing.
 *
 * Under `once` the used keys stop blocking as soon as nothing playable is left unused — also when
 * that happened through other teams draining the pools rather than through this team's own picks.
 */
export function blockedCombinationKeys(
  limit: CategoryLimit,
  teamId: string,
  rounds: Array<Pick<RoundResult, 'currentTeamId' | 'categoryIds'>>,
  usedByTeams: Record<string, string[]> | undefined,
  playableKeys: string[],
): Set<string> {
  if (limit === 'no-streak') {
    const lastIds = rounds.filter(round => round.currentTeamId === teamId).at(-1)?.categoryIds ?? []
    return lastIds.length > 0
      ? new Set([
          combinationKey(lastIds),
        ])
      : new Set()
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
 * deal a track has been played — `playableKeys` is taken after the pick, from the updated pools.
 */
export function recordOnceUsage(used: string[], key: string, playableKeys: string[]): string[] {
  const next = used.includes(key)
    ? used
    : [...used, key]
  return hasUsedEveryPlayable(next, playableKeys)
    ? []
    : next
}
