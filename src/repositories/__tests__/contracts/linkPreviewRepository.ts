import type { LinkPreviewRepository } from '../../types'
import type { LinkPreview, LinkPreviewStatus } from '@/db/schemas'
import { beforeEach, describe, expect, it, vi } from 'vitest'

function makePreview(url: string, status: LinkPreviewStatus, overrides: Partial<LinkPreview> = {}): LinkPreview {
  return {
    url,
    status,
    retryCount: 0,
    ...overrides,
  }
}

/**
 * What every implementation of `LinkPreviewRepository` has to do. Data goes in and out through the
 * interface alone, so that the same tests run against any storage. Needs an environment whose `Blob` the
 * storage can keep, which jsdom's is not.
 */
export function describeLinkPreviewRepository(name: string, repository: LinkPreviewRepository) {
  async function save(...previews: LinkPreview[]) {
    for (const preview of previews)
      await repository.save(preview)
  }

  describe(`${name} as a LinkPreviewRepository`, () => {
    beforeEach(async () => {
      await repository.delete(await repository.getUrls())
    })

    it('should give back a saved record with its image', async () => {
      await save(makePreview('a', 'fetched', {
        imageBlob: new Blob(['image'], { type: 'image/png' }),
        fetchedAt: 5,
      }))

      const { imageBlob, ...rest } = (await repository.get('a'))!
      expect(rest).toEqual(makePreview('a', 'fetched', { fetchedAt: 5 }))
      expect(imageBlob).toBeInstanceOf(Blob)
      expect(imageBlob!.type).toBe('image/png')
      expect(await imageBlob!.text()).toBe('image')
    })

    it('should give undefined for a URL without a record', async () => {
      expect(await repository.get('missing')).toBeUndefined()
    })

    it('should replace the whole record of the same URL', async () => {
      await save(
        makePreview('a', 'error', { error: 'HTTP 500', retryCount: 2 }),
        makePreview('a', 'pending'),
      )

      expect(await repository.get('a')).toEqual(makePreview('a', 'pending'))
      expect(await repository.get('a')).not.toHaveProperty('error')
    })

    it('should list the records of one status by URL', async () => {
      await save(
        makePreview('c', 'pending'),
        makePreview('b', 'error'),
        makePreview('a', 'pending'),
      )

      expect(await repository.getByStatus('pending')).toEqual([
        makePreview('a', 'pending'),
        makePreview('c', 'pending'),
      ])
      expect(await repository.getByStatus('fetched')).toEqual([])
    })

    it('should list the URLs of all records', async () => {
      await save(makePreview('b', 'fetched'), makePreview('a', 'pending'))

      expect((await repository.getUrls()).sort()).toEqual(['a', 'b'])
    })

    it('should update only the given fields, removing those given as undefined', async () => {
      await save(makePreview('a', 'error', { error: 'HTTP 500', nextRetryAt: 9, retryCount: 2 }))

      await repository.update('a', { status: 'pending', error: undefined, nextRetryAt: undefined })

      const updated = await repository.get('a')
      expect(updated).toEqual(makePreview('a', 'pending', { retryCount: 2 }))
      expect(updated).not.toHaveProperty('error')
      expect(updated).not.toHaveProperty('nextRetryAt')
      expect(await repository.getByStatus('error')).toEqual([])
    })

    it('should not bring a deleted record back with an update', async () => {
      await save(makePreview('a', 'pending'))
      await repository.delete(['a'])

      await repository.update('a', { status: 'fetched' })

      expect(await repository.getUrls()).toEqual([])
    })

    it('should delete only the records asked for, and not mind missing ones', async () => {
      await save(makePreview('a', 'pending'), makePreview('b', 'pending'), makePreview('c', 'pending'))

      await repository.delete(['a', 'missing', 'c'])
      await repository.delete([])

      expect(await repository.getUrls()).toEqual(['b'])
    })

    it('should observe one record', async () => {
      const next = vi.fn()
      const stop = repository.observe('a')(next)
      await vi.waitFor(() => expect(next.mock.calls).toEqual([
        [undefined],
      ]))

      await save(makePreview('a', 'pending'))
      await vi.waitFor(() => expect(next).toHaveBeenLastCalledWith(makePreview('a', 'pending')))

      await repository.update('a', { status: 'error' })
      await vi.waitFor(() => expect(next).toHaveBeenLastCalledWith(makePreview('a', 'error')))
      stop()
    })

    it('should observe the URLs by status, never the same one in both lists', async () => {
      await save(makePreview('a', 'error'), makePreview('b', 'fetched'), makePreview('c', 'pending'))
      const next = vi.fn()
      const stop = repository.observeUrlsByStatus()(next)
      await vi.waitFor(() => expect(next).toHaveBeenLastCalledWith({
        fetched: ['b'],
        error: ['a'],
      }))

      await repository.update('a', { status: 'fetched' })
      await vi.waitFor(() => expect(next).toHaveBeenLastCalledWith({
        fetched: ['a', 'b'],
        error: [],
      }))

      // Only the list of failed ones changes here, and that alone has to be noticed too.
      await repository.update('c', { status: 'error' })
      await vi.waitFor(() => expect(next).toHaveBeenLastCalledWith({
        fetched: ['a', 'b'],
        error: ['c'],
      }))
      for (const [{ fetched, error }] of next.mock.calls)
        expect(fetched.filter((url: string) => error.includes(url))).toEqual([])
      stop()
    })
  })
}
