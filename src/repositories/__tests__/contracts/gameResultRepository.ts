import type { GameResultRepository } from '../../types'
import type { GameResult } from '@/db/schemas'
import { beforeEach, describe, expect, it } from 'vitest'

function makeResult(id: string, finishedAt: number): GameResult {
  return {
    id,
    createdAt: 1,
    finishedAt,
    gameMode: 'random',
    teams: [
      { id: 'red', name: 'Red', totalScore: 10 },
    ],
    rounds: [],
    selectedPlaylists: [
      { id: 'playlist-1', name: 'Playlist', coverArt: 'cover-1' },
    ],
  }
}

/**
 * Fails while it is being read, whether a storage clones the value or turns it into JSON. A storage that
 * turns everything into JSON before its first write never gets to writing here, so it needs a test of
 * its own for a write that fails halfway.
 */
function makeUnstorableResult(id: string): GameResult {
  return {
    ...makeResult(id, 1),
    get rounds(): GameResult['rounds'] {
      throw new Error('This result cannot be read')
    },
  }
}

/**
 * What every implementation of `GameResultRepository` has to do. Data goes in and out through the
 * interface alone, so that the same tests run against any storage.
 */
export function describeGameResultRepository(name: string, repository: GameResultRepository) {
  async function storedIds() {
    return (await repository.getAll()).map(result => result.id).sort()
  }

  describe(`${name} as a GameResultRepository`, () => {
    beforeEach(async () => {
      for (const id of await storedIds())
        await repository.delete(id)
    })

    it('should give back a saved result whole', async () => {
      await repository.save(makeResult('a', 1))

      expect(await repository.get('a')).toEqual(makeResult('a', 1))
    })

    it('should give undefined for a result that is not there', async () => {
      expect(await repository.get('missing')).toBeUndefined()
    })

    it('should replace the result of the same id', async () => {
      await repository.save(makeResult('a', 1))
      const replacement = {
        ...makeResult('a', 2),
        selectedPlaylists: [],
      }
      await repository.save(replacement)

      expect(await repository.getAll()).toEqual([replacement])
    })

    it('should keep what was saved when the objects outside change', async () => {
      const result = makeResult('a', 1)
      await repository.save(result)

      result.teams[0].totalScore = 50
      const read = await repository.get('a')
      read!.teams[0].totalScore = 70

      expect(await repository.get('a')).toEqual(makeResult('a', 1))
    })

    it('should list all results, the most recently finished first', async () => {
      await repository.save(makeResult('b-middle', 2))
      await repository.save(makeResult('c-oldest', 1))
      await repository.save(makeResult('a-newest', 3))

      const all = await repository.getAll()

      expect(all.map(result => result.id)).toEqual(['a-newest', 'b-middle', 'c-oldest'])
    })

    it('should save many results at once, replacing those already there', async () => {
      await repository.save(makeResult('a', 1))

      await repository.saveAll([
        makeResult('a', 3),
        makeResult('b', 2),
      ])

      expect(await repository.getAll()).toEqual([
        makeResult('a', 3),
        makeResult('b', 2),
      ])
    })

    it('should keep the last of two results of the same id saved at once', async () => {
      await repository.saveAll([
        makeResult('a', 1),
        makeResult('a', 2),
      ])

      expect(await repository.getAll()).toEqual([
        makeResult('a', 2),
      ])
    })

    it('should take an empty list to save', async () => {
      await repository.saveAll([])

      expect(await repository.getAll()).toEqual([])
    })

    it('should save none of the results when one of them cannot be stored', async () => {
      await repository.save(makeResult('a', 1))

      await expect(repository.saveAll([
        makeResult('a', 5),
        makeResult('b', 2),
        makeUnstorableResult('c'),
        makeResult('d', 4),
      ])).rejects.toThrow()

      expect(await repository.getAll()).toEqual([
        makeResult('a', 1),
      ])
    })

    it('should delete only the result asked for, and not mind a missing one', async () => {
      await repository.save(makeResult('a', 1))
      await repository.save(makeResult('b', 2))

      await repository.delete('a')
      await repository.delete('missing')

      expect(await storedIds()).toEqual(['b'])
    })

    it('should visit every result once', async () => {
      await repository.save(makeResult('a', 1))
      await repository.save(makeResult('b', 2))
      const visited: GameResult[] = []

      await repository.each(result => visited.push(result))

      expect(visited).toHaveLength(2)
      expect(visited).toEqual(expect.arrayContaining([
        makeResult('a', 1),
        makeResult('b', 2),
      ]))
    })
  })
}
