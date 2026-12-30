import type { LocalGame } from '@/db/schemas'
import { describe, expect, it } from 'vitest'
import { defaultLocalGameSettings } from '@/lib/gameSettings'
import { gameStateSchema } from '@/types'
import { toGameState } from '../gameState'
import { decade, genre } from './gameFixtures'

const COVER = 'http://navidrome.test/share/img/x'

function makeGame(game: Partial<LocalGame> = {}): LocalGame {
  return {
    id: 'game',
    createdAt: 1,
    status: 'playing',
    teams: [
      {
        id: 'red',
        name: 'Red',
        score: 7,
        roundScores: [2, 5],
        disabled: false,
      },
      {
        id: 'blue',
        name: 'Blue',
        score: 0,
        roundScores: [],
        disabled: false,
      },
    ],
    settings: {
      ...defaultLocalGameSettings(),
      gameMode: 'category',
      maxRounds: 10,
      saveGame: false,
    },
    currentRound: 3,
    trackPoolState: { availableTrackIds: [], playedTrackIds: [] },
    currentTeamId: 'red',
    currentTrackId: 'secret-id',
    currentCategoryIds: ['80s'],
    currentSkippedDimensionIds: ['genre'],
    roundPhase: 'playing',
    rounds: [],
    navidromeTracks: {
      'secret-id': {
        id: 'secret-id',
        overlayKey: 'secret-key',
        title: 'Secret title',
        artist: 'Secret artist',
        albumName: 'Secret album',
        albumId: 'secret-album',
        coverArt: 'secret-cover',
        playbackRange: null,
        fields: {},
      },
    },
    navidromeSources: [],
    minDistances: [],
    dimensions: [
      decade(),
      genre(),
    ],
    basePoints: 10,
    ...game,
  }
}

function stateOf(game: Partial<LocalGame> = {}, options: Partial<Parameters<typeof toGameState>[1]> = {}) {
  const state = toGameState(makeGame(game), { hideScores: false, coverUrl: COVER, ...options })
  // The players check it with the same schema.
  return state && gameStateSchema.strict().parse(state)
}

describe('toGameState', () => {
  it('has nothing to show before the first round', () => {
    expect(stateOf({ currentRound: 0 })).toBeNull()
  })

  it('shows the round while it is played, with what was left to chance as a question mark', () => {
    expect(stateOf()).toEqual({
      gameId: 'game',
      roundNumber: 3,
      maxRounds: 10,
      phase: 'playing',
      acceptsAnswers: false,
      currentTeamId: 'red',
      combination: { name: 'The 80s · ?', points: 15 },
      standings: [
        { teamId: 'red', score: 7, roundPoints: 5 },
        { teamId: 'blue', score: 0, roundPoints: 0 },
      ],
      track: null,
    })
  })

  it.each(['pickingCategory', 'playing'] as const)('gives nothing of the track away in %s', (roundPhase) => {
    const sent = JSON.stringify(stateOf({ roundPhase }))
    expect(sent).not.toMatch(/secret/i)
    expect(sent).not.toContain(COVER)
  })

  it.each(['scoring', 'leaderboard'] as const)('shows the track in %s', (roundPhase) => {
    expect(stateOf({ roundPhase })).toMatchObject({
      phase: roundPhase,
      combination: { name: 'The 80s · ?' },
      track: {
        title: 'Secret title',
        artist: 'Secret artist',
        album: 'Secret album',
        coverUrl: COVER,
      },
    })
  })

  it('says whether the players answer from their devices', () => {
    const { settings } = makeGame()
    expect(stateOf({
      settings: { ...settings, answersOnDevices: true },
    })?.acceptsAnswers).toBe(true)
    expect(stateOf({
      settings: { ...settings, answersOnDevices: false },
    })?.acceptsAnswers).toBe(false)
  })

  it('has no combination while one is being picked and when the round has none', () => {
    expect(stateOf({ roundPhase: 'pickingCategory' })?.combination).toBeNull()
    expect(stateOf({ currentCategoryIds: [], currentSkippedDimensionIds: [] })?.combination).toBeNull()
  })

  it('hides the scores until the end of the game', () => {
    expect(stateOf({ roundPhase: 'leaderboard' }, { hideScores: true })?.standings).toBeNull()
    expect(stateOf({ status: 'finished' }, { hideScores: true })?.standings).toHaveLength(2)
  })

  it('ends without a turn, a combination and a track, whatever phase the game was left in', () => {
    expect(stateOf({ status: 'finished', roundPhase: 'scoring' })).toMatchObject({
      phase: 'finished',
      currentTeamId: null,
      combination: null,
      track: null,
    })
  })

  it('keeps to the limits of the server', () => {
    const { navidromeTracks } = makeGame()
    // The limit falls in the middle of the emoji.
    navidromeTracks['secret-id'].title = `${'a'.repeat(499)}😀`
    const track = stateOf({ roundPhase: 'scoring', navidromeTracks }, { coverUrl: `http://${'a'.repeat(2000)}` })?.track
    expect(track).toMatchObject({
      title: 'a'.repeat(499),
      coverUrl: null,
    })
  })
})
