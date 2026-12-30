<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useRoomStore } from '@/stores'
import { ANSWER_MAX_LENGTH } from '@/types'

const roomStore = useRoomStore()
const id = useId()

const text = ref('')

const canSend = computed(() =>
  roomStore.isConnected && roomStore.sentAnswer === null && text.value.trim() !== '',
)

function send() {
  if (canSend.value)
    roomStore.answer(text.value.trim())
}
</script>

<template>
  <div>
    <form v-if="!roomStore.hasTeamAnswered" class="flex flex-col gap-2" @submit.prevent="send">
      <Label :for="id">Your answer</Label>
      <div class="flex gap-2">
        <!-- An iPhone zooms the page in on a field with text smaller than 16 px. -->
        <Input
          :id="id"
          v-model="text"
          :maxlength="ANSWER_MAX_LENGTH"
          autocomplete="off"
          autocorrect="off"
          autocapitalize="off"
          spellcheck="false"
          enterkeyhint="send"
          class="min-w-0 flex-1 text-base"
        />
        <Button type="submit" :disabled="!canSend">
          Send
        </Button>
      </div>
    </form>
    <!-- Always in the page, because screen readers announce only what changes inside a known status. -->
    <div role="status" class="text-center wrap-anywhere">
      <template v-if="roomStore.hasTeamAnswered">
        <p class="font-semibold">
          Your team has answered
        </p>
        <p v-if="roomStore.sentAnswer" class="text-muted-foreground">
          {{ roomStore.sentAnswer }}
        </p>
      </template>
    </div>
  </div>
</template>
