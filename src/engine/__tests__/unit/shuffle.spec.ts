import { describe, expect, it } from 'vitest'
import { shuffle } from '../../shuffle'
import { seededRandom } from '../seededRandom'

describe('shuffle', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']

  // Literal orders on purpose: they pin the algorithm and the order it draws numbers in.
  it('gives a fixed order for a fixed seed', () => {
    expect(shuffle(items, seededRandom(1))).toEqual(['c', 'b', 'g', 'h', 'e', 'd', 'a', 'f'])
  })

  it('gives another order for another seed', () => {
    expect(shuffle(items, seededRandom(2))).toEqual(['e', 'a', 'h', 'd', 'g', 'b', 'c', 'f'])
  })

  it('gives the same order every time for the same seed', () => {
    expect(shuffle(items, seededRandom(7))).toEqual(shuffle(items, seededRandom(7)))
  })

  it('returns a permutation and leaves the input untouched', () => {
    const input = [...items]
    const result = shuffle(input, seededRandom(1))

    expect(input).toEqual(items)
    expect(result).not.toBe(input)
    expect([...result].sort()).toEqual(items)
  })

  it('keeps repeated items', () => {
    expect(shuffle(['a', 'a', 'b'], seededRandom(1)).sort()).toEqual(['a', 'a', 'b'])
  })

  it('draws one number per position but the first, and none for an empty or single-item list', () => {
    let draws = 0
    const counting = () => {
      draws++
      return 0
    }

    expect(shuffle([], counting)).toEqual([])
    expect(shuffle(['a'], counting)).toEqual(['a'])
    expect(draws).toBe(0)

    shuffle(items, counting)
    expect(draws).toBe(items.length - 1)
  })
})
