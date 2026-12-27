import type { LocalGuessLevel } from './schemas'

/** What a round was played for, from the side of the team being scored. */
export type ScoreStake
  = | { mode: 'random', fullPoints: number }
    | {
      mode: 'category'
      /** Absent for a track the host forced: it has no categories, so nothing sets its worth. */
      fullPoints?: number
      /** Whether it is the round of the team being scored; only another team can take a round over. */
      isCurrentTeam: boolean
    }

/** What another team gets for taking a round over: half of its worth, rounded to whole points. */
export function takeoverPoints(roundPoints: number): number {
  return Math.round(roundPoints / 2)
}

/**
 * What the points a team got say about its answer. Any other non-zero score, a negative one
 * included, counts as a partial answer — `artist`.
 */
export function classifyScore(points: number, stake: ScoreStake): LocalGuessLevel {
  if (points === 0)
    return 'none'
  if (stake.fullPoints === undefined)
    return 'artist'
  if (points >= stake.fullPoints)
    return 'full'
  if (stake.mode === 'category' && !stake.isCurrentTeam && points >= takeoverPoints(stake.fullPoints))
    return 'takeover'
  return 'artist'
}
