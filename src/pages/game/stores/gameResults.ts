import type { RoundTrack } from './navidromeTrack'
import type { GameResult, LocalGame, RoundResult } from '@/db/schemas'
import type { LocalGuessLevel } from '@/engine'
import { classifyScore } from '@/engine'
import { describeRoundCombination } from './roundCategories'

/**
 * What is remembered of the round being scored. `answers` holds what the host said each answer was;
 * for a team without one the points decide.
 */
export function buildRoundResult(
  game: LocalGame,
  track: RoundTrack,
  scores: Map<string, number>,
  answers: Map<string, LocalGuessLevel>,
): RoundResult {
  const combination = describeRoundCombination(game)

  return {
    roundNumber: game.currentRound,
    trackId: track.id,
    trackName: track.name,
    trackArtists: [...track.artists],
    albumName: track.albumName,
    coverArt: track.coverArt,
    previewImageUrl: track.previewImageUrl,
    categoryIds: game.currentCategoryIds,
    skippedDimensionIds: [...game.currentSkippedDimensionIds],
    categoryName: combination?.displayName,
    categoryPoints: combination?.points,
    currentTeamId: game.currentTeamId,
    currentTeamName: game.teams.find(t => t.id === game.currentTeamId)?.name,
    teamScores: game.teams.map(team => ({
      teamId: team.id,
      teamName: team.name,
      points: scores.get(team.id) ?? 0,
      result: classifyScore(
        scores.get(team.id) ?? 0,
        game.settings.gameMode === 'random'
          ? { mode: 'random', fullPoints: game.settings.standardPoints }
          : {
              mode: 'category',
              fullPoints: combination?.points,
              isCurrentTeam: team.id === game.currentTeamId,
              takeoverPercent: game.settings.outOfTurnPercent,
            },
        answers.get(team.id),
      ),
    })),
  }
}

/** The game's sources in the shape a saved result keeps them in. */
export function toResultSources(game: LocalGame): GameResult['selectedPlaylists'] {
  return game.navidromeSources.map(s => ({ id: s.id, name: s.name, coverArt: s.coverArt }))
}

/** What is saved of a finished game. Shares nothing with `game`, which may be a reactive proxy. */
export function buildGameResult(game: LocalGame, finishedAt: number): GameResult {
  return {
    id: game.id,
    createdAt: game.createdAt,
    finishedAt,
    gameMode: game.settings.gameMode,
    teams: game.teams.map(t => ({
      id: t.id,
      name: t.name,
      totalScore: t.score,
    })),
    rounds: JSON.parse(JSON.stringify(game.rounds)) as RoundResult[],
    selectedPlaylists: toResultSources(game),
  }
}
