<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useRoomStore } from '@/stores'
import { teamNameSchema } from '@/types'

const roomStore = useRoomStore()
const id = useId()

const name = ref('')
const invalidName = ref('')
let requestedName = ''

const error = computed(() => invalidName.value || roomStore.teamNameError)

function create() {
  if (!roomStore.isConnected)
    return
  const parsed = teamNameSchema.safeParse(name.value.trim())
  invalidName.value = parsed.error?.issues[0].message ?? ''
  if (!parsed.success)
    return
  requestedName = parsed.data
  roomStore.createTeam(parsed.data)
}

// After a refusal the team of that name is somebody else's.
watch(() => roomStore.teamNameError, (refusal) => {
  if (refusal)
    requestedName = ''
})

watch(() => roomStore.room?.teams, (teams) => {
  if (requestedName && name.value.trim() === requestedName && teams?.some(team => team.name === requestedName)) {
    name.value = ''
    requestedName = ''
  }
})
</script>

<template>
  <!-- Not a form of its own, because the host has it inside the form of the setup. -->
  <div class="flex flex-col gap-2">
    <Label :for="id">New team</Label>
    <div class="flex gap-2">
      <Input
        :id="id"
        v-model="name"
        placeholder="Team name"
        autocomplete="off"
        class="min-w-0 flex-1"
        :aria-invalid="error !== ''"
        :aria-describedby="error ? `${id}-error` : undefined"
        @keydown.enter.prevent="create"
      />
      <Button type="button" :disabled="!roomStore.isConnected" @click="create">
        Create
      </Button>
    </div>
    <p v-if="error" :id="`${id}-error`" role="alert" class="
      text-sm text-destructive
    "
    >
      {{ error }}
    </p>
  </div>
</template>
