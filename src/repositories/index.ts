import type { ContestRepository, GameRepository, GameResultRepository } from './types'
import { dexieContestRepository } from './dexie/contestRepository'
import { dexieGameRepository } from './dexie/gameRepository'
import { dexieGameResultRepository } from './dexie/gameResultRepository'

// The only place that knows which storage the app runs on: everything else imports from here and sees
// just the interface.
export const contestRepository: ContestRepository = dexieContestRepository
export const gameRepository: GameRepository = dexieGameRepository
export const gameResultRepository: GameResultRepository = dexieGameResultRepository
