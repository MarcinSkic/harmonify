import type { ContestRepository } from '../../types'
import type { Contest } from '@/db/schemas'
import { beforeEach, describe, expect, it, vi } from 'vitest'

function makeContest(id: string, name: string, overrides: Partial<Contest> = {}): Contest {
  return {
    id,
    name,
    dimensions: [
      {
        id: `${id}-dimension`,
        name: 'Categories',
        optional: false,
        skipMultiplier: 1,
        categories: [],
      },
    ],
    basePoints: 10,
    valueLimitations: [],
    minDistances: [],
    createdAt: 1,
    ...overrides,
  }
}

/**
 * Fails while it is being read, whether a storage clones the value or turns it into JSON. A storage that
 * turns everything into JSON before its first write never gets to writing here, so it needs a test of
 * its own for a write that fails halfway.
 */
function makeUnstorableContest(id: string): Contest {
  return {
    ...makeContest(id, id),
    get dimensions(): Contest['dimensions'] {
      throw new Error('This contest cannot be read')
    },
  }
}

/**
 * What every implementation of `ContestRepository` has to do. Data goes in and out through the interface
 * alone, so that the same tests run against any storage.
 */
export function describeContestRepository(name: string, repository: ContestRepository) {
  async function save(...contests: Contest[]) {
    await repository.change(() => contests)
  }

  describe(`${name} as a ContestRepository`, () => {
    beforeEach(async () => {
      for (const { id } of await repository.getAll())
        await repository.delete(id)
    })

    it('should give back a saved contest whole, and undefined for one that is not there', async () => {
      const contest = makeContest('a', 'Anime', {
        settings: {
          maxRounds: null,
          randomStartRange: [0, 50],
        },
      })
      await save(contest)

      expect(await repository.get('a')).toEqual(contest)
      expect(await repository.get('missing')).toBeUndefined()
    })

    it('should list the contests by name, capital letters first', async () => {
      await save(
        makeContest('1', 'ą'),
        makeContest('2', 'b'),
        makeContest('3', 'B'),
        makeContest('4', 'a'),
      )

      expect((await repository.getAll()).map(contest => contest.name)).toEqual(['B', 'a', 'b', 'ą'])
    })

    it('should delete only the contest asked for, and not mind a missing one', async () => {
      await save(makeContest('a', 'A'), makeContest('b', 'B'))

      await repository.delete('a')
      await repository.delete('missing')

      expect(await repository.getAll()).toEqual([
        makeContest('b', 'B'),
      ])
    })

    describe('change', () => {
      it('should run the plan once, on all stored contests', async () => {
        await save(makeContest('a', 'A'), makeContest('b', 'B'))
        const plan = vi.fn((_stored: Contest[]): Contest[] => [])

        await repository.change(plan)

        expect(plan).toHaveBeenCalledTimes(1)
        expect(plan.mock.calls[0][0]).toHaveLength(2)
        expect(plan.mock.calls[0][0]).toEqual(expect.arrayContaining([
          makeContest('a', 'A'),
          makeContest('b', 'B'),
        ]))
      })

      it('should add new contests, replace stored ones whole and leave the others alone', async () => {
        await save(
          makeContest('a', 'A', {
            settings: { trackDuration: 7 },
          }),
          makeContest('b', 'B'),
        )

        await repository.change(() => [
          makeContest('a', 'A2'),
          makeContest('c', 'C'),
        ])

        expect(await repository.getAll()).toEqual([
          makeContest('a', 'A2'),
          makeContest('b', 'B'),
          makeContest('c', 'C'),
        ])
        expect(await repository.get('a')).not.toHaveProperty('settings')
      })

      it('should keep the last of two contests of the same id', async () => {
        await repository.change(() => [
          makeContest('a', 'First'),
          makeContest('a', 'Last'),
        ])

        expect(await repository.getAll()).toEqual([
          makeContest('a', 'Last'),
        ])
      })

      it('should keep what was saved when the objects outside change', async () => {
        const contest = makeContest('a', 'A')
        await save(contest)

        contest.dimensions[0].name = 'Changed'
        await repository.change((stored) => {
          stored[0].dimensions[0].name = 'Changed'
          return []
        })

        expect(await repository.get('a')).toEqual(makeContest('a', 'A'))
      })

      it('should keep both of two changes made at once', async () => {
        await save(makeContest('a', 'A'))
        const addOnePoint = () => repository.change(stored =>
          stored.map(contest => ({ ...contest, basePoints: contest.basePoints + 1 })))

        await Promise.all([
          addOnePoint(),
          addOnePoint(),
        ])

        expect((await repository.get('a'))!.basePoints).toBe(12)
      })

      it('should save nothing and pass the error on when the plan throws', async () => {
        await save(makeContest('a', 'A'))
        const error = new Error('Refused')

        await expect(repository.change(() => {
          throw error
        })).rejects.toBe(error)

        expect(await repository.getAll()).toEqual([
          makeContest('a', 'A'),
        ])
      })

      it('should save nothing when one of the contests cannot be stored', async () => {
        await save(makeContest('a', 'A'))

        await expect(repository.change(() => [
          makeContest('a', 'Changed'),
          makeContest('b', 'B'),
          makeUnstorableContest('c'),
        ])).rejects.toThrow('This contest cannot be read')

        expect(await repository.getAll()).toEqual([
          makeContest('a', 'A'),
        ])
      })

      it('should work again after a change that failed', async () => {
        await expect(repository.change(() => {
          throw new Error('Refused')
        })).rejects.toThrow('Refused')

        await save(makeContest('a', 'A'))

        expect(await repository.getAll()).toEqual([
          makeContest('a', 'A'),
        ])
      })
    })

    it('should observe one contest from before it is there until it is deleted', async () => {
      const next = vi.fn()
      const stop = repository.observe('a')(next)
      await vi.waitFor(() => expect(next.mock.calls).toEqual([
        [undefined],
      ]))

      await save(makeContest('a', 'A'))
      await vi.waitFor(() => expect(next).toHaveBeenLastCalledWith(makeContest('a', 'A')))

      await save(makeContest('a', 'Renamed'))
      await vi.waitFor(() => expect(next).toHaveBeenLastCalledWith(makeContest('a', 'Renamed')))

      await repository.delete('a')
      await vi.waitFor(() => expect(next).toHaveBeenLastCalledWith(undefined))
      stop()
    })

    it('should observe all contests by name, and be silent once stopped', async () => {
      const stopped = vi.fn()
      const listening = vi.fn()
      const stopFirst = repository.observeAll()(stopped)
      const stopSecond = repository.observeAll()(listening)
      await vi.waitFor(() => expect(stopped.mock.calls).toEqual([
        [[]],
      ]))
      stopFirst()

      await save(makeContest('b', 'B'), makeContest('a', 'A'))

      await vi.waitFor(() => expect(listening).toHaveBeenLastCalledWith([
        makeContest('a', 'A'),
        makeContest('b', 'B'),
      ]))
      expect(stopped).toHaveBeenCalledTimes(1)
      stopSecond()
    })
  })
}
