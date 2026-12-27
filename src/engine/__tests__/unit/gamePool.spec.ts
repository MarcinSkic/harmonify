import type { FieldLimitation } from '../../schemas'
import type { LimitedTrack } from '../../valuesLimitations'
import { describe, expect, it } from 'vitest'
import { prepareGamePool } from '../../gamePool'
import { shuffle } from '../../shuffle'
import { applyValuesLimitations } from '../../valuesLimitations'
import { seededRandom } from '../seededRandom'

function track(id: string, work: string): LimitedTrack {
  return {
    id,
    fields: {
      work: [work],
    },
  }
}

describe('prepareGamePool', () => {
  const tracks = [
    track('m1', 'Madoka'),
    track('m2', 'Madoka'),
    track('m3', 'Madoka'),
    track('n1', 'Nanoha'),
    track('n2', 'Nanoha'),
    track('f1', 'Fate'),
  ]
  const onePerWork: FieldLimitation[] = [
    { name: 'work', selfLimit: 1 },
  ]

  it('applies the limitations to the already shuffled pool', () => {
    expect(prepareGamePool(tracks, onePerWork, seededRandom(3)))
      .toEqual(applyValuesLimitations(shuffle(tracks, seededRandom(3)), onePerWork).admitted)
  })
})
