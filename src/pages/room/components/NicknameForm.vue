<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useRoomStore } from '@/stores'
import { nicknameSchema } from '@/types'

const roomStore = useRoomStore()
const id = useId()

const nickname = ref('')
const invalidNickname = ref('')

const error = computed(() => invalidNickname.value || roomStore.nicknameError)
const isChanged = computed(() => nickname.value.trim() !== roomStore.self?.nickname)

watch(() => roomStore.self?.nickname, (current) => {
  nickname.value = current ?? ''
  invalidNickname.value = ''
}, { immediate: true })

function save() {
  if (!roomStore.isConnected || !isChanged.value)
    return
  const parsed = nicknameSchema.safeParse(nickname.value.trim())
  invalidNickname.value = parsed.error?.issues[0].message ?? ''
  if (parsed.success)
    roomStore.changeNickname(parsed.data)
}
</script>

<template>
  <form class="flex flex-col gap-2" @submit.prevent="save">
    <Label :for="id">Your nickname</Label>
    <div class="flex gap-2">
      <Input
        :id="id"
        v-model="nickname"
        autocomplete="nickname"
        class="min-w-0 flex-1"
        :aria-invalid="error !== ''"
        :aria-describedby="error ? `${id}-error` : undefined"
      />
      <Button type="submit" :disabled="!roomStore.isConnected || !isChanged">
        Save
      </Button>
    </div>
    <p v-if="error" :id="`${id}-error`" role="alert" class="
      text-sm text-destructive
    "
    >
      {{ error }}
    </p>
  </form>
</template>
