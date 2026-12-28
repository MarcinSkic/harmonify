import { describeGameResultRepository } from '../../__tests__/contracts/gameResultRepository'
import { dexieGameResultRepository } from '../gameResultRepository'

describeGameResultRepository('Dexie', dexieGameResultRepository)
