import type { FieldLimitation } from '../schemas'
import type { LimitedTrack } from '../valuesLimitations'
import { describe, expect, it } from 'vitest'
import { prepareGamePool } from '../gamePool'
import { shuffle } from '../shuffle'
import { applyValuesLimitations } from '../valuesLimitations'
import { seededRandom } from './seededRandom'

function track(id: string, work: string): LimitedTrack {
  return {
    id,
    fields: {
      work: [work],
    },
  }
}

function idsOf(tracks: LimitedTrack[]): string[] {
  return tracks.map(({ id }) => id)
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

  it('lets a fixed set of tracks through for a fixed seed', () => {
    expect(idsOf(prepareGamePool(tracks, onePerWork, seededRandom(1)))).toEqual(['n2', 'm2', 'f1'])
    expect(idsOf(prepareGamePool(tracks, onePerWork, seededRandom(2)))).toEqual(['m1', 'n1', 'f1'])
  })

  it('makes the same cut for the same seed', () => {
    expect(prepareGamePool(tracks, onePerWork, seededRandom(7)))
      .toEqual(prepareGamePool(tracks, onePerWork, seededRandom(7)))
  })

  it('gives the whole pool shuffled without limitations', () => {
    expect(idsOf(prepareGamePool(tracks, [], seededRandom(1)))).toEqual(['n2', 'm2', 'f1', 'm3', 'm1', 'n1'])
  })

  it('applies the limitations to the already shuffled pool', () => {
    expect(prepareGamePool(tracks, onePerWork, seededRandom(3)))
      .toEqual(applyValuesLimitations(shuffle(tracks, seededRandom(3)), onePerWork).admitted)
  })

  it('leaves the input untouched', () => {
    const input = [...tracks]
    prepareGamePool(input, onePerWork, seededRandom(1))

    expect(input).toEqual(tracks)
  })

  it('gives an empty pool for no tracks', () => {
    expect(prepareGamePool([], onePerWork, seededRandom(1))).toEqual([])
  })
})
