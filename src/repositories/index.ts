import type {
  ContestRepository,
  GameRepository,
  GameResultRepository,
  LinkPreviewRepository,
  OverlayFieldRepository,
  TrackOverlayRepository,
} from './types'
import { dexieContestRepository } from './dexie/contestRepository'
import { dexieGameRepository } from './dexie/gameRepository'
import { dexieGameResultRepository } from './dexie/gameResultRepository'
import { dexieLinkPreviewRepository } from './dexie/linkPreviewRepository'
import { dexieOverlayFieldRepository } from './dexie/overlayFieldRepository'
import { dexieTrackOverlayRepository } from './dexie/trackOverlayRepository'

// The only place that knows which storage the app runs on: everything else imports from here and sees
// just the interface.
export const contestRepository: ContestRepository = dexieContestRepository
export const gameRepository: GameRepository = dexieGameRepository
export const gameResultRepository: GameResultRepository = dexieGameResultRepository
export const linkPreviewRepository: LinkPreviewRepository = dexieLinkPreviewRepository
export const overlayFieldRepository: OverlayFieldRepository = dexieOverlayFieldRepository
export const trackOverlayRepository: TrackOverlayRepository = dexieTrackOverlayRepository
