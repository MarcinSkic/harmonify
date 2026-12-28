import type { OverlayFieldRepository } from '../../types'
import type { OverlayField } from '@/db/schemas'
import { beforeEach, describe, expect, it, vi } from 'vitest'

function makeField(name: string, overrides: Partial<OverlayField> = {}): OverlayField {
  return {
    name,
    type: 'text',
    createdAt: 1,
    ...overrides,
  }
}

/**
 * What every implementation of `OverlayFieldRepository` has to do. Data goes in and out through the
 * interface alone, so that the same tests run against any storage.
 */
export function describeOverlayFieldRepository(name: string, repository: OverlayFieldRepository) {
  describe(`${name} as an OverlayFieldRepository`, () => {
    beforeEach(async () => {
      for (const field of await repository.getAll())
        await repository.delete(field.name)
    })

    it('should replace the field of the same name, and keep names that differ in case apart', async () => {
      await repository.save(makeField('mood'))
      await repository.save(makeField('Mood'))
      await repository.save(makeField('mood', { type: 'number' }))

      expect(await repository.get('mood')).toEqual(makeField('mood', { type: 'number' }))
      expect(await repository.get('Mood')).toEqual(makeField('Mood'))
      expect(await repository.get('missing')).toBeUndefined()
    })

    it('should list the fields by name, capital letters first', async () => {
      for (const fieldName of ['b', 'a', 'B'])
        await repository.save(makeField(fieldName))

      expect((await repository.getAll()).map(field => field.name)).toEqual(['B', 'a', 'b'])
    })

    it('should delete only the field asked for, and not mind a missing one', async () => {
      await repository.save(makeField('a'))
      await repository.save(makeField('b'))

      await repository.delete('a')
      await repository.delete('missing')

      expect(await repository.getAll()).toEqual([
        makeField('b'),
      ])
    })

    it('should observe all fields by name, and be silent once stopped', async () => {
      const stopped = vi.fn()
      const listening = vi.fn()
      const stopFirst = repository.observeAll()(stopped)
      const stopSecond = repository.observeAll()(listening)
      await vi.waitFor(() => expect(stopped.mock.calls).toEqual([
        [[]],
      ]))
      stopFirst()

      await repository.save(makeField('b'))
      await repository.save(makeField('a'))

      await vi.waitFor(() => expect(listening).toHaveBeenLastCalledWith([
        makeField('a'),
        makeField('b'),
      ]))
      expect(stopped).toHaveBeenCalledTimes(1)
      stopSecond()
    })
  })
}
