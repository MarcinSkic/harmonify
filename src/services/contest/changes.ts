// Shared helpers for changing a stored contest inside one unit of the repository.

import type { Contest } from '@/db/schemas'
import { contestRepository } from '@/repositories'

export function findContestOrThrow(stored: Contest[], contestId: string): Contest {
  const contest = stored.find(contest => contest.id === contestId)
  if (!contest)
    throw new Error(`Contest ${contestId} does not exist`)
  return contest
}

/** The contest with `changes` on top. A key changed to `undefined` is removed, not stored as such. */
function withChanges(contest: Contest, changes: Partial<Contest>): Contest {
  const changed = {
    ...contest,
    ...changes,
  }
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined)
      Reflect.deleteProperty(changed, key)
  }
  return changed
}

/** Changes a contest, or does nothing when it is gone: it may have been deleted while being edited. */
export function changesIfStored(stored: Contest[], contestId: string, changes: Partial<Contest>): Contest[] {
  return stored
    .filter(contest => contest.id === contestId)
    .map(contest => withChanges(contest, changes))
}

/** Works out the changes from the stored contest in one unit, so two edits cannot overwrite each other. */
export async function changeContest(contestId: string, change: (contest: Contest, stored: Contest[]) => Partial<Contest>): Promise<void> {
  await contestRepository.change((stored) => {
    const contest = findContestOrThrow(stored, contestId)
    return [
      withChanges(contest, change(contest, stored)),
    ]
  })
}
