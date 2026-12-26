<script setup lang="ts">
import { Button } from '@/components/ui/button'
import GameDataForm from './GameDataForm.vue'
</script>

<template>
  <div
    class="
      grid w-[80vw] gap-5
      lg:w-auto lg:grid-cols-[minmax(auto,600px)_270px] lg:items-start
    "
  >
    <div class="rounded-lg border p-4 text-center">
      <h2 class="text-xl font-semibold tracking-tight">
        Room games are temporarily unavailable
      </h2>
      <p class="mt-2 text-sm text-muted-foreground">
        Multiplayer is being moved to Navidrome. Until that is done, a game cannot be started in a room.
      </p>
    </div>
    <GameDataForm />
    <Button class="min-w-32 place-self-center" type="button" disabled>
      Play!
    </Button>
  </div>
</template>
