import type { Ref } from 'vue'
import type { PreviewCoverage } from '../usePreviewCoverage'
import type { LinkPreviewStatus } from '@/db/schemas'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { db } from '@/db'
import { usePreviewCoverage } from '../usePreviewCoverage'

let scope = effectScope()

beforeEach(async () => {
  scope = effectScope()
  await db.linkPreviews.clear()
})

afterEach(() => {
  scope.stop()
})

function savePreview(url: string, status: LinkPreviewStatus) {
  return db.linkPreviews.put({ url, status, retryCount: 0 })
}

function coverageOf(urls: Ref<string[]>) {
  return scope.run(() => usePreviewCoverage(urls))!
}

async function expectCoverage(coverage: Ref<PreviewCoverage>, expected: PreviewCoverage) {
  await vi.waitFor(() => expect(coverage.value).toEqual(expected))
}

describe('usePreviewCoverage', () => {
  it('should count the previews by status, leaving out those of other URLs', async () => {
    await savePreview('ready', 'fetched')
    await savePreview('failed', 'error')
    await savePreview('waiting', 'pending')
    await savePreview('other', 'fetched')

    const coverage = coverageOf(ref(['ready', 'failed', 'waiting']))

    await expectCoverage(coverage, {
      total: 3,
      ready: 1,
      pending: 1,
      failed: 1,
    })
  })

  it('should count a repeated URL once', async () => {
    await savePreview('a', 'fetched')

    const coverage = coverageOf(ref(['a', 'a', 'b', 'b']))

    await expectCoverage(coverage, {
      total: 2,
      ready: 1,
      pending: 1,
      failed: 0,
    })
  })

  it('should count a URL without a row as pending', async () => {
    const coverage = coverageOf(ref(['a']))

    await expectCoverage(coverage, {
      total: 1,
      ready: 0,
      pending: 1,
      failed: 0,
    })
  })

  it('should follow a status change', async () => {
    await savePreview('a', 'pending')
    const coverage = coverageOf(ref(['a']))
    await expectCoverage(coverage, {
      total: 1,
      ready: 0,
      pending: 1,
      failed: 0,
    })

    await db.linkPreviews.update('a', { status: 'error' })
    await expectCoverage(coverage, {
      total: 1,
      ready: 0,
      pending: 0,
      failed: 1,
    })

    await db.linkPreviews.update('a', { status: 'fetched' })
    await expectCoverage(coverage, {
      total: 1,
      ready: 1,
      pending: 0,
      failed: 0,
    })
  })

  it('should follow a change of the list, down to zeros for an empty one', async () => {
    await savePreview('a', 'fetched')
    await savePreview('b', 'error')
    const urls = ref(['a'])
    const coverage = coverageOf(urls)
    await expectCoverage(coverage, {
      total: 1,
      ready: 1,
      pending: 0,
      failed: 0,
    })

    urls.value = ['b', 'c']
    await expectCoverage(coverage, {
      total: 2,
      ready: 0,
      pending: 1,
      failed: 1,
    })

    urls.value = []
    await nextTick()
    expect(coverage.value).toEqual({
      total: 0,
      ready: 0,
      pending: 0,
      failed: 0,
    })
  })

  it('should give zeros for a list empty from the start', () => {
    expect(coverageOf(ref([])).value).toEqual({
      total: 0,
      ready: 0,
      pending: 0,
      failed: 0,
    })
  })
})
