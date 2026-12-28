<script setup lang="ts">
import RoomTeamForm from '@/components/room/RoomTeamForm.vue'
import RoomTeamList from '@/components/room/RoomTeamList.vue'
</script>

<template>
  <div
    class="
      flex h-full flex-col gap-3 overflow-y-auto rounded-lg border px-5 py-4
    "
  >
    <h2
      class="
        text-center text-xl font-bold
        lg:text-3xl
      "
    >
      Teams
    </h2>
    <p class="text-center text-sm text-muted-foreground">
      Games in a room can't be started yet.
    </p>
    <RoomTeamForm />
    <RoomTeamList />
  </div>
</template>
