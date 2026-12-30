import type { LocalGuessLevel } from '@/engine'

export type Autoplay = 'always' | 'once' | 'never'

/** `guess` is "title - artist - album". */
export interface DisplayedGuess {
  id: string
  guess: string
}

export interface Track {
  title: string
  artists: string[]
  album: string
  coverUrl: string
}

export interface PlayerScore {
  guid: string
  nickname: string
  score: number
  /** One for every round played so far. */
  roundResults: {
    score: number
    guess: string
    guessLevel: LocalGuessLevel
  }[]
}

export interface PlayedTrack {
  track: Track
  userGuess: string
  guessLevel: LocalGuessLevel
  score: number
}
