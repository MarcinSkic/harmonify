import type { Contest } from '@/db/schemas'
import { saveAs } from 'file-saver'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { contestFileName, serializeContestsJSON } from '@/lib/contestJson'
import { useContestsStore } from '@/stores'

/** What can be done to a contest both from its card and from its own page. */
export function useContestActions() {
  const contestsStore = useContestsStore()
  const router = useRouter()

  function exportContest(contest: Contest) {
    const json = serializeContestsJSON([contest])
    saveAs(new Blob([json], { type: 'application/json' }), contestFileName(contest.name))
  }

  let isDuplicating = false

  /** Opens the copy, whose name and categories are the next thing to change. */
  async function duplicateContest(contest: Contest) {
    // A double click asks for one copy, not two.
    if (isDuplicating)
      return
    isDuplicating = true
    try {
      const id = await contestsStore.duplicate(contest.id)
      await router.push({
        name: 'contest',
        params: { id },
      })
    }
    catch (err) {
      toast.error(`Failed to duplicate contest: ${(err as Error).message}`)
    }
    finally {
      isDuplicating = false
    }
  }

  return { exportContest, duplicateContest }
}
