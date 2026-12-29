import type { GameState } from '@/types'
import { describe, expect, it } from 'vitest'
import { roomClientMessageSchema, roomServerMessageSchema } from '@/types'

const game: GameState = {
  gameId: 'game',
  roundNumber: 1,
  maxRounds: null,
  phase: 'playing',
  acceptsAnswers: true,
  currentTeamId: null,
  combination: { name: '80s · ?', points: null },
  standings: null,
  track: null,
}

const room = {
  id: '1234',
  hostConnected: true,
  players: [
    {
      id: 'p',
      nickname: 'Ann',
      connected: true,
      teamId: null,
    },
  ],
  teams: [
    { id: 't', name: 'Red' },
  ],
  game,
  answeredTeamIds: ['t'],
}

describe('messages of the server', () => {
  it.each([
    {
      type: 'joined',
      data: {
        roomId: '1234',
        playerId: 'p',
        token: 'secret',
        isHost: true,
      },
    },
    { type: 'room', data: room },
    {
      type: 'room',
      data: { ...room, game: null },
    },
    {
      type: 'answers',
      data: [
        {
          teamId: 't',
          playerId: 'p',
          nickname: 'Ann',
          text: 'Song',
        },
      ],
    },
    {
      type: 'error',
      data: { code: 'nameTaken', message: 'Taken' },
    },
  ])('accepts $type', (message) => {
    expect(roomServerMessageSchema.parse(message)).toEqual(message)
  })

  it.each([
    [
      'an unknown type',
      { type: 'roundStarted', data: {} },
    ],
    [
      'the old format',
      { $type: 'message/playerList', type: 'playerList', data: [] },
    ],
    [
      'a room without players',
      {
        type: 'room',
        data: { ...room, players: undefined },
      },
    ],
    [
      'an unknown phase',
      {
        type: 'room',
        data: {
          ...room,
          game: { ...game, phase: 'paused' },
        },
      },
    ],
  ])('refuses %s', (_, message) => {
    expect(roomServerMessageSchema.safeParse(message).success).toBe(false)
  })
})

describe('messages of the client', () => {
  it.each([
    {
      type: 'changeName',
      data: { nickname: 'Ann' },
    },
    {
      type: 'createTeam',
      data: { name: 'R' },
    },
    {
      type: 'joinTeam',
      data: { teamId: 't' },
    },
    { type: 'leaveTeam' },
    {
      type: 'removeTeam',
      data: { teamId: 't' },
    },
    {
      type: 'answer',
      data: { gameId: 'game', roundNumber: 1, text: 'Song' },
    },
    { type: 'publishGame', data: game },
    { type: 'publishGame', data: null },
    { type: 'clearAnswers' },
    { type: 'leave' },
    { type: 'closeRoom' },
  ])('accepts $type', (message) => {
    expect(roomClientMessageSchema.parse(message)).toEqual(message)
  })

  it.each([
    {
      type: 'changeName',
      data: { nickname: 'A' },
    },
    {
      type: 'changeName',
      data: {
        nickname: 'A'.repeat(51),
      },
    },
    {
      type: 'createTeam',
      data: { name: '' },
    },
    {
      type: 'createTeam',
      data: {
        name: 'A'.repeat(51),
      },
    },
    {
      type: 'answer',
      data: {
        gameId: 'game',
        roundNumber: 1,
        text: 'A'.repeat(201),
      },
    },
  ])('refuses $type outside its limits', (message) => {
    expect(roomClientMessageSchema.safeParse(message).success).toBe(false)
  })
})
