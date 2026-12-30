import { z } from 'zod'

/**
 * The messages of a room, exchanged with harmonify-api as `{ type, data }`. Messages without data have
 * no `data` field.
 */

export const nicknameSchema = z.string()
  .min(2, { message: 'Username must contain at least 2 characters' })
  .max(50, { message: 'Username must contain at most 50 characters' })

export const teamNameSchema = z.string()
  .min(1, { message: 'Enter a team name' })
  .max(50, { message: 'Team name must contain at most 50 characters' })

export const ANSWER_MAX_LENGTH = 200

export const roomPlayerSchema = z.object({
  id: z.string(),
  nickname: z.string(),
  connected: z.boolean(),
  teamId: z.string().nullable(),
})
export type RoomPlayer = z.infer<typeof roomPlayerSchema>

export const roomTeamSchema = z.object({
  id: z.string(),
  name: z.string(),
})
export type RoomTeam = z.infer<typeof roomTeamSchema>

/** What the host announces of the game. Nothing in it gives the track away before the `scoring` phase. */
export const gameStateSchema = z.object({
  gameId: z.string(),
  roundNumber: z.number(),
  maxRounds: z.number().nullable(),
  phase: z.enum([
    'pickingCategory',
    'playing',
    'scoring',
    'leaderboard',
    'finished',
  ]),
  /** Whether players answer from their devices. Otherwise they do it aloud. */
  acceptsAnswers: z.boolean(),
  currentTeamId: z.string().nullable(),
  /** `name` has a "?" for every dimension left to chance. */
  combination: z.object({
    name: z.string(),
    points: z.number().nullable(),
  }).nullable(),
  /** `null` when the host hides the scores. */
  standings: z.array(z.object({
    teamId: z.string(),
    score: z.number(),
    roundPoints: z.number(),
  })).nullable(),
  track: z.object({
    title: z.string(),
    artist: z.string().nullable(),
    album: z.string().nullable(),
    coverUrl: z.string().nullable(),
  }).nullable(),
})
export type GameState = z.infer<typeof gameStateSchema>

export const roomSchema = z.object({
  id: z.string(),
  hostConnected: z.boolean(),
  /** Without the host. */
  players: z.array(roomPlayerSchema),
  teams: z.array(roomTeamSchema),
  /** `null` in the lobby. */
  game: gameStateSchema.nullable(),
  answeredTeamIds: z.array(z.string()),
})
export type Room = z.infer<typeof roomSchema>

export const answerSchema = z.object({
  teamId: z.string(),
  playerId: z.string(),
  nickname: z.string(),
  text: z.string(),
})
export type Answer = z.infer<typeof answerSchema>

export const roomErrorSchema = z.object({
  code: z.enum([
    'forbidden',
    'invalidMessage',
    'nameTaken',
    'teamNotFound',
    'teamLocked',
    'answerClosed',
    'alreadyAnswered',
  ]),
  message: z.string(),
})
export type RoomError = z.infer<typeof roomErrorSchema>

export const roomServerMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('joined'),
    data: z.object({
      roomId: z.string(),
      playerId: z.string(),
      /** Known only to its owner, it lets them back in as the same player. */
      token: z.string(),
      isHost: z.boolean(),
    }),
  }),
  z.object({
    type: z.literal('room'),
    data: roomSchema,
  }),
  z.object({
    type: z.literal('answers'),
    data: z.array(answerSchema),
  }),
  z.object({
    type: z.literal('error'),
    data: roomErrorSchema,
  }),
])
export type RoomServerMessage = z.infer<typeof roomServerMessageSchema>

export const roomClientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('changeName'),
    data: z.object({ nickname: nicknameSchema }),
  }),
  z.object({
    type: z.literal('createTeam'),
    data: z.object({ name: teamNameSchema }),
  }),
  z.object({
    type: z.literal('joinTeam'),
    data: z.object({
      teamId: z.string(),
    }),
  }),
  z.object({
    type: z.literal('leaveTeam'),
  }),
  z.object({
    type: z.literal('removeTeam'),
    data: z.object({
      teamId: z.string(),
    }),
  }),
  z.object({
    type: z.literal('answer'),
    data: z.object({
      gameId: z.string(),
      roundNumber: z.number(),
      text: z.string().min(1).max(ANSWER_MAX_LENGTH),
    }),
  }),
  z.object({
    type: z.literal('publishGame'),
    data: gameStateSchema.nullable(),
  }),
  z.object({
    type: z.literal('clearAnswers'),
  }),
  z.object({
    type: z.literal('leave'),
  }),
  z.object({
    type: z.literal('closeRoom'),
  }),
])
export type RoomClientMessage = z.infer<typeof roomClientMessageSchema>
