// @vitest-environment node
// jsdom has a `Blob` of its own, which does not survive the copy IndexedDB makes.
import { describeLinkPreviewRepository } from '../../__tests__/contracts/linkPreviewRepository'
import { dexieLinkPreviewRepository } from '../linkPreviewRepository'

describeLinkPreviewRepository('Dexie', dexieLinkPreviewRepository)
