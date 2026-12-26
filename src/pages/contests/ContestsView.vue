<script setup lang="ts">
import type { Contest } from '@/db/schemas'
import { ArrowLeft, Plus } from '@lucide/vue'
import { shallowRef } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { useContestsStore } from '@/stores'
import ContestCard from './components/ContestCard.vue'
import ContestDeleteDialog from './components/ContestDeleteDialog.vue'
import ContestEditDialog from './components/ContestEditDialog.vue'
import ContestJsonExportButton from './components/ContestJsonExportButton.vue'
import ContestJsonImportButton from './components/ContestJsonImportButton.vue'
import { countLabel } from './contestLabels'

const contestsStore = useContestsStore()
const router = useRouter()

const editOpen = shallowRef(false)
const editing = shallowRef<Contest | null>(null)

function openCreate() {
  editing.value = null
  editOpen.value = true
}

function openRename(contest: Contest) {
  editing.value = contest
  editOpen.value = true
}

const deleteOpen = shallowRef(false)
const deleting = shallowRef<Contest | null>(null)

function openDelete(contest: Contest) {
  deleting.value = contest
  deleteOpen.value = true
}

async function removeContest() {
  if (!deleting.value)
    return
  try {
    await contestsStore.remove(deleting.value.id)
  }
  catch (err) {
    toast.error(`Failed to delete contest: ${(err as Error).message}`)
  }
}
</script>

<template>
  <div class="flex h-screen flex-col">
    <header class="flex flex-wrap items-center gap-3 border-b p-4">
      <Button as-child variant="ghost" size="icon">
        <RouterLink :to="{ name: 'home' }" aria-label="Back to home">
          <ArrowLeft class="size-5" />
        </RouterLink>
      </Button>

      <div class="min-w-0 flex-1">
        <h1 class="text-xl font-bold">
          Contests
        </h1>
        <p v-if="contestsStore.isLoaded" class="text-sm text-muted-foreground">
          {{ countLabel(contestsStore.contests.length, 'contest') }}
        </p>
      </div>

      <ContestJsonImportButton />
      <ContestJsonExportButton />
      <Button @click="openCreate">
        <Plus />
        <span
          class="
            sr-only
            sm:not-sr-only
          "
        >New contest</span>
      </Button>
    </header>

    <main class="min-h-0 flex-1 overflow-auto px-4 pt-6 pb-12">
      <div
        v-if="contestsStore.isLoaded && contestsStore.contests.length === 0"
        class="
          mx-auto flex max-w-3xl flex-col items-center gap-3 rounded-lg border
          border-dashed p-8 text-center text-muted-foreground
        "
      >
        <p>No contests yet.</p>
        <p class="text-sm">
          Create a contest and pick it in the game setup.
        </p>
        <Button class="mt-2" @click="openCreate">
          <Plus />
          Create first contest
        </Button>
      </div>

      <div
        v-else
        class="
          mx-auto grid max-w-350
          grid-cols-[repeat(auto-fill,minmax(min(100%,270px),1fr))] gap-4
        "
      >
        <ContestCard
          v-for="contest in contestsStore.contests"
          :key="contest.id"
          :contest="contest"
          @rename="openRename(contest)"
          @delete="openDelete(contest)"
        />
      </div>
    </main>

    <ContestEditDialog
      v-model:open="editOpen"
      :contest="editing"
      @created="id => router.push({ name: 'contest', params: { id } })"
    />
    <ContestDeleteDialog v-model:open="deleteOpen" :contest="deleting" @confirm="removeContest" />
  </div>
</template>
