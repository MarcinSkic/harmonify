import { describeGameRepository } from '../../__tests__/contracts/gameRepository'
import { dexieGameRepository } from '../gameRepository'

describeGameRepository('Dexie', dexieGameRepository)
