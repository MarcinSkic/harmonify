import type { RoundTrack } from '../navidromeTrack'
import type { LocalGame } from '@/db/schemas'
import { describe, expect, it } from 'vitest'
import { reactive, toRaw } from 'vue'
import { gameResultSchema } from '@/db/schemas'
import { defaultLocalGameSettings } from '@/lib/gameSettings'
import { buildGameResult, buildRoundResult } from '../gameResults'
import { decade, genre } from './gameFixtures'

const RED = 'red'
const BLUE = 'blue'

const track: RoundTrack = {
  id: 'a',
  name: 'Song',
  artists: ['Artist'],
  albumName: 'Album',
  coverArt: 'cover-a',
  audioUrl: 'https://navidrome.test/stream?token=secret',
  durationMs: 1000,
  playbackRange: null,
  previewImageUrl: 'https://example.com/preview.png',
}

/** Red's round for 80s · ?, worth 15 points. */
function game(overrides: Partial<LocalGame> = {}): LocalGame {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    createdAt: 1,
    status: 'playing',
    teams: [
      {
        id: RED,
        name: 'Red',
        score: 20,
        roundScores: [20],
        disabled: false,
      },
      {
        id: BLUE,
        name: 'Blue',
        score: 5,
        roundScores: [5],
        disabled: false,
      },
    ],
    settings: {
      ...defaultLocalGameSettings(),
      gameMode: 'category',
      saveGame: true,
    },
    currentRound: 2,
    trackPoolState: { availableTrackIds: [], playedTrackIds: [] },
    currentTrackId: 'a',
    currentCategoryIds: ['80s'],
    currentSkippedDimensionIds: ['genre'],
    currentTeamId: RED,
    roundPhase: 'scoring',
    rounds: [],
    navidromeTracks: {},
    navidromeSources: [
      {
        type: 'playlist',
        id: 'playlist-1',
        name: 'Dramas',
        coverArt: 'cover-1',
      },
    ],
    minDistances: [],
    dimensions: [
      decade(),
      genre(),
    ],
    basePoints: 10,
    ...overrides,
  }
}

describe('buildRoundResult', () => {
  it('keeps the track, the combination and the answer of every team', () => {
    const scores = new Map([
      [RED, 15],
    ])

    expect(buildRoundResult(game(), track, scores, new Map())).toEqual({
      roundNumber: 2,
      trackId: 'a',
      trackName: 'Song',
      trackArtists: ['Artist'],
      albumName: 'Album',
      coverArt: 'cover-a',
      previewImageUrl: 'https://example.com/preview.png',
      categoryIds: ['80s'],
      skippedDimensionIds: ['genre'],
      categoryName: 'The 80s · ?',
      categoryPoints: 15,
      currentTeamId: RED,
      currentTeamName: 'Red',
      teamScores: [
        {
          teamId: RED,
          teamName: 'Red',
          points: 15,
          result: 'full',
        },
        {
          teamId: BLUE,
          teamName: 'Blue',
          points: 0,
          result: 'none',
        },
      ],
    })
  })

  it('takes the word of the host over the points', () => {
    const scores = new Map([
      [BLUE, 15],
    ])

    const { teamScores } = buildRoundResult(game(), track, scores, new Map([
      [BLUE, 'takeover'],
    ]))

    expect(teamScores.map(({ result }) => result)).toEqual(['none', 'takeover'])
  })

  it('has no combination in a random game and measures it by the standard points', () => {
    const random = game({
      settings: {
        ...defaultLocalGameSettings(),
        gameMode: 'random',
        standardPoints: 7,
        saveGame: true,
      },
      currentCategoryIds: undefined,
      currentSkippedDimensionIds: [],
      dimensions: undefined,
      basePoints: undefined,
    })
    const scores = new Map([
      [RED, 6],
      [BLUE, 7],
    ])

    const round = buildRoundResult(random, track, scores, new Map())

    expect(round).toMatchObject({ categoryName: undefined, categoryPoints: undefined })
    expect(round.teamScores.map(({ result }) => result)).toEqual(['artist', 'full'])
  })
})

describe('buildGameResult', () => {
  it('keeps the totals, the rounds and the sources without their type', () => {
    const played = game()
    const round = buildRoundResult(played, track, new Map(), new Map())

    const result = buildGameResult({
      ...played,
      rounds: [round],
    }, 99)

    expect(result).toEqual({
      id: played.id,
      createdAt: 1,
      finishedAt: 99,
      gameMode: 'category',
      teams: [
        { id: RED, name: 'Red', totalScore: 20 },
        { id: BLUE, name: 'Blue', totalScore: 5 },
      ],
      rounds: [round],
      selectedPlaylists: [
        { id: 'playlist-1', name: 'Dramas', coverArt: 'cover-1' },
      ],
    })
    expect(gameResultSchema.safeParse(result).success).toBe(true)
  })

  it('is plain data even for a reactive game, as the storage needs', () => {
    const played = reactive(game())
    played.rounds.push(buildRoundResult(played, track, new Map(), new Map()))

    const result = buildGameResult(played, 99)

    expect(() => structuredClone(result)).not.toThrow()
    expect(result.rounds[0]).not.toBe(toRaw(played).rounds[0])
  })
})
