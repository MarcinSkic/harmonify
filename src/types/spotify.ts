import { z } from 'zod'

/**
 * Track shape of the WebSocket messages. The app no longer talks to Spotify, but the `harmonify-api`
 * server still sends and expects tracks in this shape, so it stays until multiplayer moves to
 * Navidrome and the message contract is rewritten.
 */

const imageObjectSchema = z.object({
  url: z.string(),
  height: z.number().nullable(),
  width: z.number().nullable(),
})

export const spotifyTrackSchema = z.object({
  artists: z.array(
    z.object({
      name: z.string(),
      id: z.string(),
    }),
  ),
  duration_ms: z.number(),
  name: z.string(),
  uri: z.string(),
  preview_url: z.url().nullable().optional(),
  album: z.object({
    name: z.string(),
    images: z.array(imageObjectSchema),
  }),
  guess: z.string().optional(),
})
export type SpotifyTrack = z.infer<typeof spotifyTrackSchema>
