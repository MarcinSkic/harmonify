<script setup lang="ts">
import type { Contest } from '@/db/schemas'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { categoryCountLabel } from '../contestLabels'

defineProps<{
  contest: Contest | null
}>()

const emit = defineEmits<{
  confirm: []
  closeAutoFocus: [event: Event]
}>()

const open = defineModel<boolean>('open', { required: true })
</script>

<template>
  <AlertDialog v-model:open="open">
    <AlertDialogContent @close-auto-focus="emit('closeAutoFocus', $event)">
      <AlertDialogHeader>
        <AlertDialogTitle>Delete contest?</AlertDialogTitle>
        <AlertDialogDescription v-if="contest">
          This deletes the "{{ contest.name }}" contest for good, with its {{ categoryCountLabel(contest) }}.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction @click="emit('confirm')">
          Delete
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
