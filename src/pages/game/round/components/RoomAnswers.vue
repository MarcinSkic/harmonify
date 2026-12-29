<script setup lang="ts">
import type { LocalGameTeam } from '@/db/schemas'
import type { Answer } from '@/types'
import { computed } from 'vue'

const props = defineProps<{
  /** In the order they came. */
  answers: Answer[]
  teams: LocalGameTeam[]
  /** Off when the players may be looking at this screen. */
  showText: boolean
}>()

const rows = computed(() => props.answers.map(answer => ({
  ...answer,
  teamName: props.teams.find(team => team.id === answer.teamId)?.name,
})))
</script>

<template>
  <section class="flex w-full max-w-xs flex-col gap-2 text-sm wrap-anywhere">
    <h2 class="text-muted-foreground">
      Answered
    </h2>
    <ol aria-label="Teams that answered" class="flex flex-col gap-2">
      <li
        v-for="(answer, index) in rows"
        :key="answer.teamId"
        class="rounded-md border bg-card px-3 py-2"
      >
        <p class="font-semibold">
          {{ index + 1 }}. {{ answer.teamName }}
        </p>
        <template v-if="showText">
          <p>{{ answer.text }}</p>
          <p class="text-xs text-muted-foreground">
            {{ answer.nickname }}
          </p>
        </template>
      </li>
    </ol>
  </section>
</template>
