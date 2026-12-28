import type { GameRepository } from './types'
import { dexieGameRepository } from './dexie/gameRepository'

// The only place that knows which storage the app runs on: everything else imports from here and sees
// just the interface.
export const gameRepository: GameRepository = dexieGameRepository
