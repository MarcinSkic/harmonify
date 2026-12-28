import type { GameResult } from '@/db/schemas'
import { gameResultSchema } from '@/db/schemas'
import { describeFirstIssue } from '@/lib/zodIssue'
import { gameResultRepository } from '@/repositories'

/** The most recently finished first. */
export async function getAllGameResults(): Promise<GameResult[]> {
  return gameResultRepository.getAll()
}

export async function getGameResult(id: string): Promise<GameResult | undefined> {
  return gameResultRepository.get(id)
}

export async function saveGameResult(result: GameResult): Promise<void> {
  await gameResultRepository.save(result)
}

export async function deleteGameResult(id: string): Promise<void> {
  await gameResultRepository.delete(id)
}

function downloadJson(value: unknown, fileName: string): void {
  const json = JSON.stringify(value, null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}

export function exportGameResult(result: GameResult): void {
  downloadJson(result, `harmonify-result-${result.finishedAt}.json`)
}

export function exportAllGameResults(results: GameResult[]): void {
  downloadJson(results, `harmonify-results-all-${Date.now()}.json`)
}

/**
 * Takes both a single exported result and the array "Export all" writes. All or nothing: a broken
 * entry throws before anything is stored. Returns how many results were imported.
 */
export async function importGameResults(file: File): Promise<number> {
  const json: unknown = JSON.parse(await file.text())
  const entries: unknown[] = Array.isArray(json)
    ? json
    : [json]

  const results = entries.map((entry, index) => {
    const parsed = gameResultSchema.safeParse(entry)
    if (!parsed.success)
      throw new Error(`Invalid game result #${index}: ${describeFirstIssue(parsed.error)}`)
    return parsed.data
  })

  await gameResultRepository.saveAll(results)
  return results.length
}
