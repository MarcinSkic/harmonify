<script setup lang="ts">
import type { RoomTeam } from '@/types'
import { X } from '@lucide/vue'
import { computed, useId, useTemplateRef } from 'vue'
import { Button } from '@/components/ui/button'
import { useRoomStore } from '@/stores'
import RoomPlayerName from './RoomPlayerName.vue'

const roomStore = useRoomStore()
const id = useId()
const teamList = useTemplateRef('teamList')

const teams = computed(() => roomStore.room?.teams.map(team => ({
  ...team,
  players: roomStore.room!.players.filter(player => player.teamId === team.id),
  isOwn: roomStore.self?.teamId === team.id,
})) ?? [])
const viewers = computed(() => roomStore.room?.players.filter(player => player.teamId === null) ?? [])

/** During a game only a viewer can join: nobody is to answer for two teams in one round. */
const canChangeTeam = computed(() =>
  roomStore.role === 'player' && (roomStore.isLobby || roomStore.self?.teamId === null),
)

function removeTeam(team: RoomTeam) {
  roomStore.removeTeam(team.id)
  // The button that has the focus goes away with its team.
  teamList.value?.focus()
}
</script>

<template>
  <p v-if="!roomStore.room" class="text-center text-sm text-muted-foreground">
    Loading the room…
  </p>
  <div v-else class="flex flex-col gap-4">
    <p v-if="teams.length === 0" class="text-sm text-muted-foreground">
      No teams yet
    </p>
    <ul
      ref="teamList"
      tabindex="-1"
      aria-label="Teams"
      class="
        flex flex-col gap-2
        focus:outline-hidden
      "
    >
      <li
        v-for="team in teams"
        :key="team.id"
        class="rounded-lg border bg-card p-3"
        :class="{ 'border-primary': team.isOwn }"
      >
        <div class="flex items-center gap-2">
          <h3 class="min-w-0 flex-1 font-semibold wrap-break-word">
            {{ team.name }}
          </h3>
          <Button
            v-if="canChangeTeam"
            type="button"
            size="sm"
            :variant="team.isOwn ? 'outline' : 'default'"
            :disabled="!roomStore.isConnected"
            :aria-label="`${team.isOwn ? 'Leave' : 'Join'} ${team.name}`"
            @click="team.isOwn ? roomStore.leaveTeam() : roomStore.joinTeam(team.id)"
          >
            {{ team.isOwn ? 'Leave' : 'Join' }}
          </Button>
          <Button
            v-else-if="roomStore.role === 'host'"
            type="button"
            variant="ghost"
            size="icon"
            class="size-9 shrink-0"
            :disabled="!roomStore.isConnected"
            :aria-label="`Remove ${team.name}`"
            @click="removeTeam(team)"
          >
            <X class="size-4" />
          </Button>
        </div>
        <ul v-if="team.players.length > 0" class="mt-2 flex flex-col gap-1">
          <RoomPlayerName v-for="player in team.players" :key="player.id" :player="player" />
        </ul>
        <p v-else class="mt-1 text-sm text-muted-foreground">
          No players
        </p>
      </li>
    </ul>

    <section :aria-labelledby="`${id}-viewers`">
      <h3 :id="`${id}-viewers`" class="mb-2 font-semibold">
        Viewers
      </h3>
      <ul v-if="viewers.length > 0" class="flex flex-col gap-1">
        <RoomPlayerName v-for="player in viewers" :key="player.id" :player="player" />
      </ul>
      <p v-else class="text-sm text-muted-foreground">
        Nobody without a team
      </p>
    </section>
  </div>
</template>
