import type { LocalGame, LocalGameSettings } from '@/db/schemas'
import type { CategoryDimension, FieldMinDistance } from '@/engine'
import type { FrozenNavidromeTrack, NavidromeGameSourceRef } from '@/services/navidromeGameSource'
import { createPool, startCategoryGame } from '@/engine'

/** What the setup view hands over to start a game. */
export interface GameSetup {
  /** Teams of a room bring their `id`. */
  teams: { id?: string, name: string }[]
  roomId?: string
  settings: LocalGameSettings
  sources: NavidromeGameSourceRef[]
  dimensions: CategoryDimension[]
  basePoints: number
  /**
   * Handed over by the setup view rather than materialized again here: the view already ran
   * `prepareGamePool` on it, and a second, independent materialization could disagree with it — a
   * different random cut, or a source that changed between the two fetches — leaving the round count
   * shown on setup out of sync with what actually gets played. The setup view's own `poolPending`
   * gate is what guarantees this pool is fresh, not a second fetch here, and skipping that fetch also
   * halves the Navidrome requests per game start.
   */
  pool: FrozenNavidromeTrack[]
  minDistances: FieldMinDistance[]
}

/** A game before its first round. Throws when the categories leave nothing to play. */
export function buildNewGame({ teams, roomId, settings, sources, dimensions, basePoints, pool, minDistances }: GameSetup): LocalGame {
  const isCategory = settings.gameMode === 'category'
  const trackPoolState = createPool(
    isCategory
      ? []
      : pool.map(t => t.id),
    Math.random,
  )

  const categoryGame = isCategory
    ? startCategoryGame(pool, dimensions, Math.random)
    : undefined

  const createdTeams = teams.map(t => ({
    id: t.id ?? crypto.randomUUID(),
    name: t.name,
    score: 0,
    roundScores: [],
    disabled: false,
  }))

  return {
    id: crypto.randomUUID(),
    createdAt: Date.now(),
    roomId,
    status: 'playing',
    teams: createdTeams,
    settings,
    currentRound: 0,
    trackPoolState,
    categoryPoolState: categoryGame?.categoryPoolState,
    currentTeamId: createdTeams[0]?.id,
    currentSkippedDimensionIds: [],
    roundPhase: 'playing',
    rounds: [],
    navidromeTracks: Object.fromEntries(pool.map(t => [t.id, t])),
    navidromeSources: sources,
    // Frozen with the game for the same reason as the pool: the contest stays editable while
    // a match is running, and the running match must not change under it.
    minDistances,
    // Frozen for the same reason: neither the categories nor their worth may change mid-match.
    dimensions: categoryGame?.dimensions,
    basePoints: isCategory
      ? basePoints
      : undefined,
  }
}
