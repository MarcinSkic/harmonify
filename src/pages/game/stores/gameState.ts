import type { LocalGame } from '@/db/schemas'
import type { GameState } from '@/types'
import { describeRoundCombination } from './roundCategories'

/** The limits of the room server, which refuses the whole message over them. */
const MAX_TEXT_LENGTH = 500
const MAX_URL_LENGTH = 2000

function cut(text: string): string {
  // Half of a surrogate pair left at the end would make the message unreadable.
  return text.slice(0, MAX_TEXT_LENGTH).replace(/[\uD800-\uDBFF]$/, '')
}

function cutOrNull(text: string | undefined): string | null {
  return text === undefined
    ? null
    : cut(text)
}

/** What the players in a room get to know of the game, `null` before its first round. The track is in it only once the answer is shown. */
export function toGameState(
  game: LocalGame,
  { hideScores, coverUrl }: { hideScores: boolean, coverUrl: string | null },
): GameState | null {
  if (game.currentRound === 0)
    return null

  const phase = game.status === 'finished'
    ? 'finished'
    : game.roundPhase
  const combination = phase === 'pickingCategory' || phase === 'finished'
    ? undefined
    : describeRoundCombination(game)
  const track = (phase === 'scoring' || phase === 'leaderboard') && game.currentTrackId
    ? game.navidromeTracks[game.currentTrackId]
    : undefined

  return {
    gameId: game.id,
    roundNumber: game.currentRound,
    maxRounds: game.settings.maxRounds,
    phase,
    acceptsAnswers: game.settings.answersOnDevices ?? false,
    currentTeamId: phase === 'finished'
      ? null
      : game.currentTeamId ?? null,
    combination: combination
      ? {
          name: cut(combination.displayName),
          points: combination.points ?? null,
        }
      : null,
    standings: hideScores && phase !== 'finished'
      ? null
      : game.teams.map(team => ({
          teamId: team.id,
          score: team.score,
          roundPoints: team.roundScores.at(-1) ?? 0,
        })),
    track: track
      ? {
          title: cut(track.title),
          artist: cutOrNull(track.artist),
          album: cutOrNull(track.albumName),
          coverUrl: coverUrl && coverUrl.length <= MAX_URL_LENGTH
            ? coverUrl
            : null,
        }
      : null,
  }
}
