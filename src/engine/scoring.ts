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
      /** What a takeover is worth, half when absent. */
      takeoverPercent?: number
    }

/** What another team than the one whose round it is gets for the right answer: a part of its worth, rounded to whole points. */
export function takeoverPoints(fullPoints: number, percent = 50): number {
  return Math.round(fullPoints * percent / 100)
}

/**
 * What a team's answer counts as. No points means no answer; otherwise what the host said it was
 * (`given`) holds, whatever the points. Without it the points decide, and any non-zero score that
 * reaches no threshold, a negative one included, counts as a partial answer — `artist`.
 */
export function classifyScore(points: number, stake: ScoreStake, given?: LocalGuessLevel): LocalGuessLevel {
  if (points === 0)
    return 'none'
  if (given !== undefined)
    return given
  if (stake.fullPoints === undefined)
    return 'artist'
  if (points >= stake.fullPoints)
    return 'full'
  if (stake.mode === 'category' && !stake.isCurrentTeam && points >= takeoverPoints(stake.fullPoints, stake.takeoverPercent))
    return 'takeover'
  return 'artist'
}
