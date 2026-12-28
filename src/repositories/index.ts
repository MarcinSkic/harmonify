import type { GameRepository, GameResultRepository } from './types'
import { dexieGameRepository } from './dexie/gameRepository'
import { dexieGameResultRepository } from './dexie/gameResultRepository'

// The only place that knows which storage the app runs on: everything else imports from here and sees
// just the interface.
export const gameRepository: GameRepository = dexieGameRepository
export const gameResultRepository: GameResultRepository = dexieGameResultRepository
