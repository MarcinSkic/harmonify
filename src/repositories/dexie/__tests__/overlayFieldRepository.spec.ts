import { describeOverlayFieldRepository } from '../../__tests__/contracts/overlayFieldRepository'
import { dexieOverlayFieldRepository } from '../overlayFieldRepository'

describeOverlayFieldRepository('Dexie', dexieOverlayFieldRepository)
