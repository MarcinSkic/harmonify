<script setup lang="ts">
import { X } from '@lucide/vue'
import { ref } from 'vue'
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
import { Button } from '@/components/ui/button'
import { useRoomStore } from '@/stores'
import { useCloseRoom } from '../useCloseRoom'

const roomStore = useRoomStore()
const closeRoom = useCloseRoom()
const isDialogOpen = ref(false)

function handleClick() {
  if (roomStore.isConnected && roomStore.room?.players.length)
    isDialogOpen.value = true
  else
    closeRoom()
}
</script>

<template>
  <Button
    variant="ghost"
    size="icon"
    type="button"
    aria-label="Close the room"
    @click="handleClick"
  >
    <X />
  </Button>
  <AlertDialog v-model:open="isDialogOpen">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Close the room?</AlertDialogTitle>
        <AlertDialogDescription>
          Everyone in it will be sent back to the home screen.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction @click="closeRoom">
          Close room
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
