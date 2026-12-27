import type { FieldBag, FieldLimitation } from '../../index'
import { describe, expect, it } from 'vitest'
import { prepareGamePool } from '../../index'
import { keepOrder } from '../fixtures'

/** The ids let through when the shuffle leaves the tracks in the order given. */
function admitted(tracks: Record<string, FieldBag>, limitations: FieldLimitation[]): string[] {
  const pool = Object.entries(tracks).map(([id, fields]) => ({ id, fields }))
  return prepareGamePool(pool, limitations, keepOrder).map(({ id }) => id)
}

function work(...values: string[]): FieldBag {
  return { work: values }
}

function song(workName: string, grouping: string): FieldBag {
  return {
    work: [workName],
    grouping: [grouping],
  }
}

describe('value limitations', () => {
  it('let everything through when there are none, or none that limits anything', () => {
    const tracks = {
      a: work('Madoka'),
      b: work('Madoka'),
    }

    expect(admitted(tracks, [])).toEqual(['a', 'b'])
    expect(admitted(tracks, [
      { name: 'work' },
    ])).toEqual(['a', 'b'])
  })

  it('let through as many tracks of a value as the limit says, first come first served', () => {
    const limitations = [
      { name: 'work', selfLimit: 2 },
    ]

    expect(admitted({
      a: work('Madoka'),
      b: work('Madoka'),
      c: work('Madoka'),
      d: work('Nanoha'),
    }, limitations))
      .toEqual(['a', 'b', 'd'])
    expect(admitted({
      c: work('Madoka'),
      b: work('Madoka'),
      a: work('Madoka'),
      d: work('Nanoha'),
    }, limitations))
      .toEqual(['c', 'b', 'd'])
  })

  it('do not touch a track without a value in the field, nor its pairs', () => {
    const limitations: FieldLimitation[] = [
      {
        name: 'work',
        selfLimit: 0,
        otherValuesLimit: [
          { name: 'grouping', limit: 0 },
        ],
      },
    ]

    expect(admitted({
      none: {
        grouping: ['op'],
      },
      blank: {
        work: ['', '  '],
        grouping: ['op'],
      },
      m: work('Madoka'),
    }, limitations)).toEqual(['none', 'blank'])
  })

  it('compare values regardless of case, but take the field name exactly', () => {
    const limitations = [
      { name: 'work', selfLimit: 1 },
    ]

    expect(admitted({
      a: work('Madoka'),
      b: work('MADOKA'),
    }, limitations)).toEqual(['a'])
    expect(admitted({
      a: work('Madoka'),
      b: {
        Work: ['Madoka'],
      },
    }, limitations)).toEqual(['a', 'b'])
  })

  it('count a value repeated within one track once', () => {
    expect(admitted({
      a: work('Madoka', 'madoka'),
      b: work('Madoka'),
    }, [
      { name: 'work', selfLimit: 2 },
    ])).toEqual(['a', 'b'])
  })

  it('charge every value of a track, and reject it when any of them is full', () => {
    const tracks = {
      a: work('Madoka'),
      crossover: work('Madoka', 'Nanoha'),
      b: work('Nanoha'),
      c: work('Nanoha'),
    }

    // The crossover takes one of the two places of each work.
    expect(admitted(tracks, [
      { name: 'work', selfLimit: 2 },
    ])).toEqual(['a', 'crossover', 'b'])
    // Madoka is full, so the crossover is out although Nanoha has room.
    expect(admitted(tracks, [
      { name: 'work', selfLimit: 1, multiValue: 'all' },
    ])).toEqual(['a', 'b'])
  })

  it('charge only the first value that is not blank under "first"', () => {
    expect(admitted({
      a: work(' ', 'Madoka', 'Nanoha'),
      b: work('Nanoha'),
      c: work('Madoka'),
    }, [
      { name: 'work', selfLimit: 1, multiValue: 'first' },
    ])).toEqual(['a', 'b'])
  })

  describe('of a pair of fields', () => {
    function perPair(limit: number, multiValue?: 'all' | 'first'): FieldLimitation[] {
      return [
        {
          name: 'work',
          otherValuesLimit: [
            { name: 'grouping', limit, multiValue },
          ],
        },
      ]
    }

    it('count each pair of values on its own', () => {
      expect(admitted({
        op: song('Madoka', 'op'),
        secondOp: song('madoka', 'OP'),
        ed: song('Madoka', 'ed'),
        otherOp: song('Nanoha', 'op'),
      }, perPair(1))).toEqual(['op', 'ed', 'otherOp'])
    })

    it('charge every combination of the values of a track', () => {
      const crossover = {
        work: ['Madoka', 'Nanoha'],
        grouping: ['op', 'ed'],
      }

      expect(admitted({
        crossover,
        a: song('Madoka', 'op'),
        b: song('Madoka', 'ed'),
        c: song('Nanoha', 'op'),
        d: song('Nanoha', 'ed'),
        e: song('Nanoha', 'insert'),
      }, perPair(1))).toEqual(['crossover', 'e'])
    })

    it('take only the first value of the other field under "first"', () => {
      const tracks = {
        a: {
          work: ['Madoka'],
          grouping: [' ', 'op', 'ed'],
        },
        b: song('Madoka', 'ed'),
        c: song('Madoka', 'op'),
      }

      expect(admitted(tracks, perPair(1, 'first'))).toEqual(['a', 'b'])
      expect(admitted(tracks, perPair(1))).toEqual(['a'])
    })

    it('leave a track without the other value to the limit of its own field', () => {
      expect(admitted({
        a: work('Madoka'),
        b: work('Madoka'),
        c: work('Madoka'),
      }, [
        {
          name: 'work',
          selfLimit: 2,
          otherValuesLimit: [
            { name: 'grouping', limit: 0 },
          ],
        },
      ])).toEqual(['a', 'b'])
    })

    it('charge nothing for a rejected track', () => {
      // The second op takes no place of the work, so the ed still gets the last one.
      expect(admitted({
        op: song('Madoka', 'op'),
        secondOp: song('Madoka', 'op'),
        ed: song('Madoka', 'ed'),
      }, [
        {
          name: 'work',
          selfLimit: 2,
          otherValuesLimit: [
            { name: 'grouping', limit: 1 },
          ],
        },
      ])).toEqual(['op', 'ed'])
    })
  })

  it('must all let a track through when there are several', () => {
    expect(admitted({
      a: {
        work: ['Madoka'],
        album: ['OST'],
      },
      sameAlbum: {
        work: ['Nanoha'],
        album: ['OST'],
      },
      sameWork: {
        work: ['Madoka'],
        album: ['Single'],
      },
      neither: {
        work: ['Nanoha'],
        album: ['Single'],
      },
    }, [
      { name: 'work', selfLimit: 1 },
      { name: 'album', selfLimit: 1 },
    ])).toEqual(['a', 'neither'])
  })

  it('of 0 reject everything with a value', () => {
    expect(admitted({
      a: work('Madoka'),
      none: {},
    }, [
      { name: 'work', selfLimit: 0 },
    ])).toEqual(['none'])
  })

  it('ignore the exceptions, which are only stored for now', () => {
    expect(admitted({
      a: work('Madoka'),
      b: work('Madoka'),
    }, [
      {
        name: 'work',
        selfLimit: 1,
        exceptions: [
          { value: 'Madoka', selfLimit: 5 },
        ],
      },
    ])).toEqual(['a'])
  })
})
