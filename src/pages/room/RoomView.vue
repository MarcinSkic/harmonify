<script setup lang="ts">
import RoomTeamForm from '@/components/room/RoomTeamForm.vue'
import RoomTeamList from '@/components/room/RoomTeamList.vue'
import NicknameForm from './components/NicknameForm.vue'
</script>

<template>
  <div class="mx-auto flex w-full max-w-2xl flex-col gap-6 p-4">
    <h1 class="text-center text-xl font-bold">
      Waiting for the host to start
    </h1>
    <NicknameForm />
    <section class="flex flex-col gap-3">
      <h2 class="text-lg font-bold">
        Teams
      </h2>
      <RoomTeamForm />
      <RoomTeamList />
    </section>
  </div>
</template>
