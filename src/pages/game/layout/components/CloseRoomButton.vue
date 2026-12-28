<script setup lang="ts">
import { X } from '@lucide/vue'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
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

const router = useRouter()
const roomStore = useRoomStore()
const isDialogOpen = ref(false)

function handleClick() {
  if (roomStore.isConnected && roomStore.room?.players.length)
    isDialogOpen.value = true
  else
    closeRoom()
}

function closeRoom() {
  if (!roomStore.closeRoom())
    toast.warning('You are not connected, so the room stays open. You can return to it from the home screen.')
  router.push({ name: 'home' })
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
