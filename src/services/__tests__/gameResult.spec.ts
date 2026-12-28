import type { GameResult } from '@/db/schemas'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { exportAllGameResults, exportGameResult } from '../gameResult'

function makeResult(finishedAt: number): GameResult {
  return {
    id: crypto.randomUUID(),
    createdAt: 1,
    finishedAt,
    gameMode: 'random',
    teams: [
      { id: 'red', name: 'Red', totalScore: 10 },
    ],
    rounds: [],
    selectedPlaylists: [],
  }
}

/** The files handed to the browser, in order. */
let downloads: Array<{ name: string, href: string }> = []
let blobs: Blob[] = []
const revokeObjectURL = vi.fn()

beforeEach(() => {
  downloads = []
  blobs = []
  revokeObjectURL.mockClear()
  // Missing from jsdom.
  URL.createObjectURL = (blob: Blob) => `blob:${blobs.push(blob)}`
  URL.revokeObjectURL = revokeObjectURL
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ name: this.download, href: this.href })
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('exporting game results', () => {
  it('should download one result, named after the time it finished', async () => {
    const result = makeResult(1700000000000)

    exportGameResult(result)

    expect(downloads).toEqual([
      { name: 'harmonify-result-1700000000000.json', href: 'blob:1' },
    ])
    expect(blobs[0].type).toBe('application/json')
    expect(await blobs[0].text()).toBe(JSON.stringify(result, null, 2))
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:1')
  })

  it('should download all results as one array, named after the time of the export', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1800000000000)
    const results = [
      makeResult(2),
      makeResult(1),
    ]

    exportAllGameResults(results)

    expect(downloads).toEqual([
      { name: 'harmonify-results-all-1800000000000.json', href: 'blob:1' },
    ])
    expect(await blobs[0].text()).toBe(JSON.stringify(results, null, 2))
  })
})
