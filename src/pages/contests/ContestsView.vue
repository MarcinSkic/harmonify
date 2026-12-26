<script setup lang="ts">
import type { Contest } from '@/db/schemas'
import { ArrowLeft, Plus } from '@lucide/vue'
import { shallowRef } from 'vue'
import { RouterLink } from 'vue-router'
import { Button } from '@/components/ui/button'
import { useContestsStore } from '@/stores'
import ContestCard from './components/ContestCard.vue'
import ContestEditDialog from './components/ContestEditDialog.vue'
import ContestJsonExportButton from './components/ContestJsonExportButton.vue'
import ContestJsonImportButton from './components/ContestJsonImportButton.vue'

const contestsStore = useContestsStore()

const editOpen = shallowRef(false)
const editing = shallowRef<Contest | null>(null)

function openCreate() {
  editing.value = null
  editOpen.value = true
}

function openEdit(contest: Contest) {
  editing.value = contest
  editOpen.value = true
}

async function handleDelete(id: string) {
  await contestsStore.remove(id)
}
</script>

<template>
  <div class="flex h-screen flex-col">
    <header class="flex flex-wrap items-center gap-3 border-b p-4">
      <RouterLink :to="{ name: 'home' }">
        <Button variant="ghost" size="icon">
          <ArrowLeft class="size-5" />
        </Button>
      </RouterLink>

      <div class="min-w-0 flex-1">
        <h1 class="text-xl font-bold">
          Contests
        </h1>
        <p class="text-sm text-muted-foreground">
          {{ contestsStore.contests.length }}
          {{ contestsStore.contests.length === 1 ? 'contest' : 'contests' }}
        </p>
      </div>

      <ContestJsonImportButton />
      <ContestJsonExportButton />
      <Button class="gap-2" aria-label="New contest" @click="openCreate">
        <Plus class="size-4" />
        <span
          class="
            hidden
            sm:inline
          "
        >New contest</span>
      </Button>
    </header>

    <div class="min-h-0 flex-1 overflow-auto p-4">
      <div class="mx-auto flex max-w-3xl flex-col gap-4">
        <div
          v-if="contestsStore.contests.length === 0"
          class="
            flex flex-col items-center gap-3 rounded-lg border border-dashed p-8
            text-center text-muted-foreground
          "
        >
          <p>No contests yet.</p>
          <p class="text-sm">
            Create a contest and pick it in the game setup.
          </p>
          <Button class="mt-2 gap-2" @click="openCreate">
            <Plus class="size-4" />
            Create first contest
          </Button>
        </div>

        <ContestCard
          v-for="contest in contestsStore.contests"
          :key="contest.id"
          :contest="contest"
          @edit="openEdit(contest)"
          @delete="handleDelete(contest.id)"
        />
      </div>
    </div>

    <ContestEditDialog v-model:open="editOpen" :contest="editing" />
  </div>
</template>
