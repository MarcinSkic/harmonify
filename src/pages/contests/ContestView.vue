<script setup lang="ts">
import type { Contest } from '@/db/schemas'
import { computed, shallowRef } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { useLiveQuery } from '@/composables/useLiveQuery'
import { ContestService } from '@/services'
import { useContestsStore } from '@/stores'
import ContestEditor from './components/ContestEditor.vue'

const props = defineProps<{
  id: string
}>()

const contestsStore = useContestsStore()
const router = useRouter()

/**
 * Asked for by id rather than looked up in the store: right after a contest is created or duplicated
 * the store has not heard of it yet, and that would read as missing. The answer carries the id it is
 * for, so an answer about the previous contest counts as still loading.
 */
const answer = useLiveQuery<{ id: string, contest: Contest | undefined } | null>(
  () => {
    const { id } = props
    return next => ContestService.observeContest(id)(contest => next({ id, contest }))
  },
  null,
  [
    () => props.id,
  ],
)
const isLoaded = computed(() => answer.value?.id === props.id)
const contest = computed(() => isLoaded.value
  ? answer.value?.contest
  : undefined)

/** Keeps "Contest not found" away between the deletion and leaving the page. */
const isDeleting = shallowRef(false)

async function removeContest() {
  isDeleting.value = true
  try {
    await contestsStore.remove(props.id)
    // Replaced, so that going back does not lead to a contest that is gone.
    await router.replace({ name: 'contests' })
  }
  catch (err) {
    toast.error(`Failed to delete contest: ${(err as Error).message}`)
  }
  finally {
    isDeleting.value = false
  }
}
</script>

<template>
  <div class="flex h-screen flex-col" :aria-busy="!isLoaded">
    <ContestEditor
      v-if="contest"
      :key="contest.id"
      :contest="contest"
      @delete="removeContest"
    />
    <main
      v-else-if="isLoaded && !isDeleting"
      class="m-auto flex flex-col items-center gap-4 p-4 text-center"
    >
      <h1 class="text-xl font-bold">
        Contest not found
      </h1>
      <Button as-child variant="outline">
        <RouterLink :to="{ name: 'contests' }">
          Back to contests
        </RouterLink>
      </Button>
    </main>
  </div>
</template>
