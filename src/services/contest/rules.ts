import type { ContestSettingsOverrides } from '@/db/schemas'
import type { FieldLimitation, FieldMinDistance } from '@/engine'
import { contestSettingsOverridesSchema } from '@/db/schemas'
import { findDuplicateLimitationName, findDuplicateMinDistanceName, findLimitationWithDuplicatePair } from '@/lib/contestJson'
import { resolveContestSettings, sparseContestSettings } from '@/lib/gameSettings'
import { describeFirstIssue } from '@/lib/zodIssue'
import { contestRepository } from '@/repositories'
import { changeContest, changesIfStored } from './changes'

/**
 * Sorts by `name` before writing so the exported JSON is stable across saves. Rejects a duplicate
 * `name` with an error — the UI is expected to catch this earlier, but this is the last line of
 * defense before the array is trusted as one entry per field.
 */
export async function setContestValueLimitations(contestId: string, limitations: FieldLimitation[]): Promise<void> {
  const duplicateName = findDuplicateLimitationName(limitations)
  if (duplicateName)
    throw new Error(`Duplicate value limitation "${duplicateName}"`)

  const duplicatePair = findLimitationWithDuplicatePair(limitations)
  if (duplicatePair)
    throw new Error(`Duplicate pair limit "${duplicatePair.duplicate}" in value limitation "${duplicatePair.limitation.name}"`)

  const sorted = [...limitations].sort((a, b) => a.name.localeCompare(b.name))
  await contestRepository.change(stored => changesIfStored(stored, contestId, { valueLimitations: sorted }))
}

/**
 * Same contract as `setContestValueLimitations`: sorted by `name` so the exported JSON is
 * stable across saves, and a repeated `name` is rejected rather than merged — the engine reads the
 * array as one entry per field (see `src/engine/minDistance.ts`).
 */
export async function setContestMinDistances(contestId: string, distances: FieldMinDistance[]): Promise<void> {
  const duplicateName = findDuplicateMinDistanceName(distances)
  if (duplicateName)
    throw new Error(`Duplicate minimum distance "${duplicateName}"`)

  const sorted = [...distances].sort((a, b) => a.name.localeCompare(b.name))
  await contestRepository.change(stored => changesIfStored(stored, contestId, { minDistances: sorted }))
}

/**
 * Changes only the settings the patch names. Setting one back to the app's default stops storing it.
 */
export async function updateContestSettings(contestId: string, patch: ContestSettingsOverrides): Promise<void> {
  const parsed = contestSettingsOverridesSchema.safeParse(patch)
  if (!parsed.success)
    throw new Error(describeFirstIssue(parsed.error))

  await changeContest(contestId, contest => ({
    settings: sparseContestSettings(resolveContestSettings(contest.settings, parsed.data)),
  }))
}
