import { z } from 'zod'
import { guessLevelSchema } from '@/types'
import { spotifyTrackSchema } from '@/types/spotify'

export const playedTrackSchema = z.object({
  track: spotifyTrackSchema,
  userGuess: z.string(),
  guessLevel: guessLevelSchema,
  score: z.number(),
})
export type PlayedTrack = z.infer<typeof playedTrackSchema>
