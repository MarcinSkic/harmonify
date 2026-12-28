import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { useRoomStore } from '@/stores'

/** Closes the room for everyone and goes home. */
export function useCloseRoom() {
  const router = useRouter()
  const roomStore = useRoomStore()

  return function closeRoom() {
    if (!roomStore.closeRoom())
      toast.warning('You are not connected, so the room stays open. You can return to it from the home screen.')
    router.push({ name: 'home' })
  }
}
