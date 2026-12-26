import type { MusicPlayData } from '@/types'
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

export interface MusicPlayer {
  _turnOn: () => Promise<void>
  _preload: (track: MusicPlayData) => Promise<void>
  _play: (track: MusicPlayData) => Promise<void>
  _seek: (time_ms: number) => Promise<void>
  _resume: () => Promise<void>
  _pause: () => Promise<void>
  /**
   * @param volume in range 0 to 1
   * @returns
   */
  _setVolume: (volume: number) => Promise<void>
}
