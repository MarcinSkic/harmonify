import type { Contest } from '@/db/schemas'
import type { ParsedContest } from '@/lib/contestJson'
import type { LiveQuery } from '@/repositories/types'
import { contestRepository } from '@/repositories'
import { changesIfStored, findContestOrThrow } from './changes'
import { newDimension, withNewIds } from './dimensions'

const DEFAULT_BASE_POINTS = 10

/** An import replaces the contest of the same name, so two contests sharing one would make it a guess. */
function validContestName(stored: Contest[], name: string, exceptContestId?: string): string {
  const trimmed = name.trim()
  if (!trimmed)
    throw new Error('Contest name is required')
  if (stored.some(contest => contest.name === trimmed && contest.id !== exceptContestId))
    throw new Error(`Contest "${trimmed}" already exists`)
  return trimmed
}

export async function addContest(name: string): Promise<string> {
  const id = crypto.randomUUID()
  await contestRepository.change(stored => [
    {
      id,
      name: validContestName(stored, name),
      dimensions: [
        newDimension(),
      ],
      basePoints: DEFAULT_BASE_POINTS,
      valueLimitations: [],
      minDistances: [],
      createdAt: Date.now(),
    },
  ])
  return id
}

/** "Name (copy)", or the first free "Name (copy N)" from 2 up. */
function freeCopyName(stored: Contest[], name: string): string {
  const taken = new Set(stored.map(contest => contest.name))
  let copyName = `${name} (copy)`
  for (let n = 2; taken.has(copyName); n++)
    copyName = `${name} (copy ${n})`
  return copyName
}

/** Copies the whole contest, rules included, so that editing either one leaves the other alone. */
export async function duplicateContest(id: string): Promise<string> {
  const copyId = crypto.randomUUID()
  await contestRepository.change((stored) => {
    const source = findContestOrThrow(stored, id)
    return [
      {
        ...source,
        id: copyId,
        name: freeCopyName(stored, source.name),
        dimensions: withNewIds(source.dimensions),
        createdAt: Date.now(),
      },
    ]
  })
  return copyId
}

/**
 * `dimensions` is deliberately not writable here: dimensions and their categories only change
 * through `dimensions.ts` and `categories.ts`, which keep names unique and the contest never without a dimension.
 * Neither is `settings`: `updateContestSettings` checks the values and stores only the changed ones.
 */
export async function updateContest(id: string, data: Partial<Omit<Contest, 'id' | 'createdAt' | 'dimensions' | 'settings'>>): Promise<void> {
  if (data.basePoints !== undefined && !(Number.isFinite(data.basePoints) && data.basePoints > 0))
    throw new Error(`Base points must be a positive number, got ${data.basePoints}`)

  await contestRepository.change(stored => changesIfStored(stored, id, data.name === undefined
    ? data
    : {
        ...data,
        name: validContestName(stored, data.name, id),
      }))
}

export async function deleteContest(id: string): Promise<void> {
  await contestRepository.delete(id)
}

export async function getContest(id: string): Promise<Contest | undefined> {
  return contestRepository.get(id)
}

export function observeContest(id: string): LiveQuery<Contest | undefined> {
  return contestRepository.observe(id)
}

export async function getAllContests(): Promise<Contest[]> {
  return contestRepository.getAll()
}

export function observeAllContests(): LiveQuery<Contest[]> {
  return contestRepository.observeAll()
}

/**
 * The file is the source of truth: a contest stored under the same name is replaced whole, keeping only
 * its id and `createdAt`. All contests are written as one unit, so a failure imports none.
 */
export async function importContests(rows: ParsedContest[]): Promise<{ created: number, updated: number }> {
  let created = 0
  let updated = 0

  await contestRepository.change((stored) => {
    const contestByName = new Map(stored.map(contest => [contest.name, contest]))

    return rows.map((row) => {
      const existing = contestByName.get(row.name)
      if (existing)
        updated++
      else
        created++
      return {
        ...row,
        id: existing?.id ?? crypto.randomUUID(),
        dimensions: withNewIds(row.dimensions),
        createdAt: existing?.createdAt ?? Date.now(),
      }
    })
  })

  return { created, updated }
}
