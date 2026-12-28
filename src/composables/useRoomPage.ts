import type { RoomRole } from '@/stores/room'
import { watch } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { ROOM_CLOSE_MESSAGES, roomRouteOf } from '@/lib/room'
import { useRoomStore } from '@/stores'

/** For the layouts of a room's pages: reports refusals, and leads away when the room is gone or the role changes. */
export function useRoomPage(pageRole: RoomRole) {
  const router = useRouter()
  const roomStore = useRoomStore()

  // Immediate, because the room may change while the page is still loading.
  watch(() => roomStore.closeReason, (reason) => {
    if (!reason)
      return
    toast.error(ROOM_CLOSE_MESSAGES[reason])
    router.push({ name: 'home' })
  }, { immediate: true })

  // A server that no longer knows the token lets its owner in as a new player.
  watch(() => roomStore.role, (role) => {
    if (role && role !== pageRole) {
      router.replace({
        name: roomRouteOf(role),
        params: { id: roomStore.roomId! },
      })
    }
  }, { immediate: true })

  watch(() => roomStore.serverError, (error) => {
    if (error)
      toast.error(error.message)
  })
}
