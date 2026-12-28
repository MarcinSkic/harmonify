import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db'
import { toLiveQuery } from '../liveQuery'

const observeNames = toLiveQuery(async () => (await db.overlayFields.toArray()).map(field => field.name))

function addField(name: string) {
  return db.overlayFields.put({ name, type: 'text', createdAt: 1 })
}

beforeEach(async () => {
  await db.overlayFields.clear()
})

describe('toLiveQuery', () => {
  it('should emit the first result, and a new one after a write', async () => {
    await addField('mood')
    const next = vi.fn()

    const stop = observeNames(next)
    await vi.waitFor(() => expect(next).toHaveBeenLastCalledWith(['mood']))

    await addField('year')
    await vi.waitFor(() => expect(next).toHaveBeenLastCalledWith(['mood', 'year']))
    stop()
  })

  it('should be silent once stopped, while another listener still hears the change', async () => {
    const stopped = vi.fn()
    const listening = vi.fn()
    const stopFirst = observeNames(stopped)
    const stopSecond = observeNames(listening)
    await vi.waitFor(() => expect(stopped).toHaveBeenCalledTimes(1))

    stopFirst()
    await addField('mood')

    await vi.waitFor(() => expect(listening).toHaveBeenLastCalledWith(['mood']))
    expect(stopped).toHaveBeenCalledTimes(1)
    stopSecond()
  })

  it('should not emit at all when stopped before the first result', async () => {
    const stopped = vi.fn()
    const listening = vi.fn()

    observeNames(stopped)()
    const stopSecond = observeNames(listening)

    await vi.waitFor(() => expect(listening).toHaveBeenCalled())
    expect(stopped).not.toHaveBeenCalled()
    stopSecond()
  })
})
