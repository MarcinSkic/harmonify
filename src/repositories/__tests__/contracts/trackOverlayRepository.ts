import type { TrackOverlayRepository } from '../../types'
import type { TrackOverlay } from '@/db/schemas'
import { beforeEach, describe, expect, it, vi } from 'vitest'

function makeOverlay(id: string, overrides: Partial<TrackOverlay> = {}): TrackOverlay {
  return {
    id,
    title: `Track ${id}`,
    playbackRange: { startMs: 1000, endMs: 2000 },
    enabled: true,
    customFields: { mood: 'happy' },
    updatedAt: 1,
    ...overrides,
  }
}

/**
 * Fails while it is being read, whether a storage clones the value or turns it into JSON. A storage that
 * turns everything into JSON before its first write never gets to writing here, so it needs a test of
 * its own for a write that fails halfway.
 */
function makeUnstorableOverlay(id: string): TrackOverlay {
  return {
    ...makeOverlay(id),
    get customFields(): TrackOverlay['customFields'] {
      throw new Error('This overlay cannot be read')
    },
  }
}

/**
 * What every implementation of `TrackOverlayRepository` has to do. Data goes in and out through the
 * interface alone, so that the same tests run against any storage.
 */
export function describeTrackOverlayRepository(name: string, repository: TrackOverlayRepository) {
  async function save(...overlays: TrackOverlay[]) {
    for (const overlay of overlays)
      await repository.change(overlay.id, () => overlay)
  }

  async function storedById() {
    return (await repository.getAll()).sort((a, b) => a.id.localeCompare(b.id))
  }

  describe(`${name} as a TrackOverlayRepository`, () => {
    beforeEach(async () => {
      // The interface has no plain delete: `move` deletes every `from`, also the key just saved.
      await repository.move((await repository.getAll()).map(row => ({ row, from: row.id })))
    })

    it('should give back a saved overlay whole, and undefined for one that is not there', async () => {
      await save(makeOverlay('a'))

      expect(await repository.get('a')).toEqual(makeOverlay('a'))
      expect(await repository.get('missing')).toBeUndefined()
    })

    it('should get the overlays found under many keys, leaving the missing ones out', async () => {
      await save(makeOverlay('a'), makeOverlay('b'), makeOverlay('c'))

      const found = await repository.getMany(['c', 'missing', 'a'])

      expect(found).toHaveLength(2)
      expect(found).toEqual(expect.arrayContaining([
        makeOverlay('a'),
        makeOverlay('c'),
      ]))
      expect(await repository.getMany([])).toEqual([])
    })

    it('should visit every overlay once', async () => {
      await save(makeOverlay('a'), makeOverlay('b'))
      const visited: string[] = []

      await repository.each(overlay => visited.push(overlay.id))

      expect(visited.sort()).toEqual(['a', 'b'])
    })

    describe('change', () => {
      it('should run the plan once, on the overlay of the key', async () => {
        await save(makeOverlay('a'), makeOverlay('b'))
        const plan = vi.fn((): undefined => undefined)

        await repository.change('a', plan)
        await repository.change('missing', plan)

        expect(plan.mock.calls).toEqual([
          [
            makeOverlay('a'),
          ],
          [undefined],
        ])
      })

      it('should replace the overlay whole and leave the others alone', async () => {
        await save(makeOverlay('a', { artist: 'Artist' }), makeOverlay('b'))

        await repository.change('a', () => makeOverlay('a', { title: 'Renamed' }))

        expect(await storedById()).toEqual([
          makeOverlay('a', { title: 'Renamed' }),
          makeOverlay('b'),
        ])
        expect(await repository.get('a')).not.toHaveProperty('artist')
      })

      it('should write nothing when the plan returns nothing', async () => {
        await save(makeOverlay('a'))

        await repository.change('a', () => undefined)
        await repository.change('missing', () => undefined)

        expect(await repository.getAll()).toEqual([
          makeOverlay('a'),
        ])
      })

      it('should keep both of two changes made at once', async () => {
        const addField = (field: string) => repository.change('a', stored => ({
          ...makeOverlay('a'),
          customFields: { ...stored?.customFields, [field]: 'value' },
        }))

        await Promise.all([
          addField('first'),
          addField('second'),
        ])

        expect((await repository.get('a'))!.customFields).toEqual({ first: 'value', second: 'value' })
      })

      it('should save nothing and pass the error on when the plan throws', async () => {
        await save(makeOverlay('a'))
        const error = new Error('Refused')

        await expect(repository.change('a', () => {
          throw error
        })).rejects.toBe(error)

        expect(await repository.get('a')).toEqual(makeOverlay('a'))
      })
    })

    describe('move', () => {
      it('should save the overlays under their new keys and delete the old ones', async () => {
        await save(makeOverlay('old-1'), makeOverlay('old-2'), makeOverlay('other'))

        await repository.move([
          {
            row: makeOverlay('new-1'),
            from: 'old-1',
          },
          {
            row: makeOverlay('new-2'),
            from: 'old-2',
          },
        ])

        expect(await storedById()).toEqual([
          makeOverlay('new-1'),
          makeOverlay('new-2'),
          makeOverlay('other'),
        ])
      })

      it('should move nothing when one of the overlays cannot be stored', async () => {
        await save(makeOverlay('old-1'), makeOverlay('old-2'))

        await expect(repository.move([
          {
            row: makeOverlay('new-1'),
            from: 'old-1',
          },
          {
            row: makeUnstorableOverlay('new-2'),
            from: 'old-2',
          },
        ])).rejects.toThrow()

        expect(await storedById()).toEqual([
          makeOverlay('old-1'),
          makeOverlay('old-2'),
        ])
      })
    })
  })
}
