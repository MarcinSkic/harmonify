<script setup lang="ts">
import type { Contest } from '@/db/schemas'
import { ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useContestsStore } from '@/stores'

const props = defineProps<{
  contest: Contest | null
}>()

const emit = defineEmits<{
  created: [id: string]
  closeAutoFocus: [event: Event]
}>()

const open = defineModel<boolean>('open', { required: true })

const contestsStore = useContestsStore()
const name = ref('')

watch(
  () => [open.value, props.contest] as const,
  ([isOpen, contest]) => {
    if (!isOpen)
      return
    name.value = contest?.name ?? ''
  },
  { immediate: true },
)

async function handleSubmit() {
  const trimmed = name.value.trim()
  if (!trimmed) {
    toast.error('Name is required')
    return
  }

  try {
    if (props.contest)
      await contestsStore.update(props.contest.id, trimmed)
    else
      emit('created', await contestsStore.create(trimmed))
    open.value = false
  }
  catch (err) {
    toast.error(`Failed to save contest: ${(err as Error).message}`)
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-w-sm" @close-auto-focus="emit('closeAutoFocus', $event)">
      <DialogHeader>
        <DialogTitle>{{ contest ? 'Rename contest' : 'New contest' }}</DialogTitle>
      </DialogHeader>

      <form class="grid gap-4 py-2" @submit.prevent="handleSubmit">
        <div class="grid gap-2">
          <Label for="contest-name">Name</Label>
          <Input
            id="contest-name"
            v-model="name"
            placeholder="e.g. Anime Quizy"
            autocomplete="off"
          />
        </div>
      </form>

      <DialogFooter>
        <Button type="button" variant="ghost" @click="open = false">
          Cancel
        </Button>
        <Button type="button" @click="handleSubmit">
          {{ contest ? 'Save' : 'Create' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
