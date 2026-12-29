import type { RoomCloseReason, RoomConnection, RoomTarget } from '@/services/roomConnection'
import type { Answer, GameState, Room, RoomClientMessage, RoomError, RoomServerMessage } from '@/types'
import { useStorage } from '@vueuse/core'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { z } from 'zod'
import { LOCAL_STORAGE, SESSION_STORAGE } from '@/consts'
import { RoomConnectionService } from '@/services'
import { nicknameSchema } from '@/types'

export type RoomRole = 'host' | 'player'

export type RoomStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'openedElsewhere'

/** `superseded`: the player has gone elsewhere before getting in. */
export type EnterResult = 'joined' | 'superseded' | RoomCloseReason

const roomSessionsSchema = z.record(z.string(), z.object({
  token: z.string(),
  playerId: z.string(),
  isHost: z.boolean(),
}))
type RoomSessions = z.infer<typeof roomSessionsSchema>

function parseSessions(raw: string): RoomSessions {
  try {
    return roomSessionsSchema.parse(JSON.parse(raw))
  }
  catch {
    return {}
  }
}

/** The room this tab is in. What is in it changes only with the snapshots the server sends. */
export const useRoomStore = defineStore('room', () => {
  /** Who this tab is in each room, by room id: every tab is a player of its own, also after a reload. */
  const sessions = useStorage<RoomSessions>(SESSION_STORAGE.ROOM_SESSIONS, {}, sessionStorage, {
    serializer: { read: parseSessions, write: JSON.stringify },
    writeDefaults: false,
  })
  const savedNickname = useStorage(LOCAL_STORAGE.NICKNAME, '', undefined, { writeDefaults: false })

  const status = ref<RoomStatus>('idle')
  const roomId = ref<string | null>(null)
  const playerId = ref<string | null>(null)
  const role = ref<RoomRole | null>(null)
  const room = shallowRef<Room | null>(null)
  /** Of the round in `room`, in the order they came. Only the host gets them. */
  const answers = shallowRef<Answer[]>([])
  /** What this player sent in the round in `room`, unless it was refused or may have been lost on the way. */
  const sentAnswer = ref<string | null>(null)
  /** Set when the room the player was in is gone. */
  const closeReason = ref<RoomCloseReason | null>(null)

  const nicknameError = ref('')
  const teamNameError = ref('')
  /** The last refusal that has no field of its own to show it. */
  const serverError = shallowRef<RoomError | null>(null)

  const isConnected = computed(() => status.value === 'connected')
  const self = computed(() => room.value?.players.find(player => player.id === playerId.value))
  /** Teams can be put together: no game has been announced, or it is over. */
  const isLobby = computed(() => !room.value?.game || room.value.game.phase === 'finished')
  const hasTeamAnswered = computed(() => {
    const teamId = self.value?.teamId
    return !!teamId && !!room.value?.answeredTeamIds.includes(teamId)
  })
  const hostedRoomId = computed(() =>
    Object.entries(sessions.value).find(([, session]) => session.isHost)?.[0],
  )

  let connection: RoomConnection | null = null
  let entrance: Promise<EnterResult> | null = null
  let settleEntrance: ((result: EnterResult) => void) | null = null
  /** `nameTaken` does not say which name it is about, but answers come in the order of requests. */
  let lastNameRequest: { of: 'nickname' | 'team', name: string } | null = null
  /** The saved nickname sent on entry, until it is answered: the player did not ask for it, so its refusal is silent. */
  let unansweredSavedNickname: string | null = null

  function connect(target: RoomTarget): Promise<EnterResult> {
    disconnect()
    status.value = 'connecting'
    entrance = new Promise((resolve) => {
      settleEntrance = resolve
    })
    connection = RoomConnectionService.open(target, {
      onMessage: handleMessage,
      onReconnecting: () => {
        status.value = 'reconnecting'
        if (!hasTeamAnswered.value)
          sentAnswer.value = null
      },
      onClosed: handleClosed,
    })
    return entrance
  }

  function create() {
    return connect('newRoom')
  }

  /** As the player or the host this tab already is in that room, otherwise as a new player. */
  function enter(id: string): Promise<EnterResult> {
    if (roomId.value === id && entrance)
      return entrance

    const entering = connect({ roomId: id, token: sessions.value[id]?.token })
    roomId.value = id
    return entering
  }

  /** Leaves the page, not the room: the player stays on the list as absent, and can come back. */
  function disconnect() {
    connection?.close()
    connection = null
    settleEntrance?.('superseded')
    settleEntrance = null
    entrance = null
    lastNameRequest = null
    unansweredSavedNickname = null
    status.value = 'idle'
    roomId.value = null
    playerId.value = null
    role.value = null
    room.value = null
    answers.value = []
    sentAnswer.value = null
    closeReason.value = null
    nicknameError.value = ''
    teamNameError.value = ''
    serverError.value = null
  }

  function forgetSession(id: string) {
    const { [id]: _, ...others } = sessions.value
    sessions.value = others
  }

  function handleMessage(message: RoomServerMessage) {
    if (message.type === 'joined')
      handleJoined(message.data)
    else if (message.type === 'room')
      handleRoom(message.data)
    else if (message.type === 'answers')
      answers.value = message.data
    else if (message.type === 'error')
      handleError(message.data)
  }

  function handleJoined(joined: Extract<RoomServerMessage, { type: 'joined' }>['data']) {
    const { token, isHost } = joined
    const isNewPlayer = sessions.value[joined.roomId]?.playerId !== joined.playerId

    roomId.value = joined.roomId
    playerId.value = joined.playerId
    role.value = isHost ? 'host' : 'player'
    status.value = 'connected'
    sessions.value = {
      ...sessions.value,
      [joined.roomId]: { token, isHost, playerId: joined.playerId },
    }

    // Someone coming back keeps their nickname: another tab may have saved a different one since.
    unansweredSavedNickname = null
    if (isNewPlayer && !isHost && nicknameSchema.safeParse(savedNickname.value).success) {
      unansweredSavedNickname = savedNickname.value
      send({
        type: 'changeName',
        data: { nickname: savedNickname.value },
      })
    }
  }

  function handleRoom(snapshot: Room) {
    const previous = room.value?.game
    if (snapshot.game?.gameId !== previous?.gameId || snapshot.game?.roundNumber !== previous?.roundNumber) {
      answers.value = []
      sentAnswer.value = null
    }
    room.value = snapshot
    // Only now, because the state of the room decides which page opens.
    settleEntrance?.('joined')
    settleEntrance = null
    if (self.value?.nickname === unansweredSavedNickname)
      unansweredSavedNickname = null
    if (lastNameRequest?.of === 'nickname' && self.value?.nickname === lastNameRequest.name) {
      savedNickname.value = lastNameRequest.name
      lastNameRequest = null
    }
  }

  function handleError(error: RoomError) {
    const isAboutSavedNickname = unansweredSavedNickname !== null
    unansweredSavedNickname = null
    if (isAboutSavedNickname && error.code === 'nameTaken')
      return

    if (error.code !== 'nameTaken')
      sentAnswer.value = null
    // The locked field says it already.
    if (error.code === 'alreadyAnswered')
      return

    if (error.code !== 'nameTaken' || !lastNameRequest) {
      serverError.value = error
      return
    }
    const target = lastNameRequest.of === 'nickname'
      ? nicknameError
      : teamNameError
    target.value = `"${lastNameRequest.name}" is already taken in this room`
  }

  function handleClosed(reason: RoomCloseReason) {
    if (roomId.value && (reason === 'roomClosed' || reason === 'notFound'))
      forgetSession(roomId.value)

    if (settleEntrance) {
      settleEntrance(reason)
      settleEntrance = null
      disconnect()
      return
    }

    connection = null
    entrance = null
    if (reason === 'openedElsewhere') {
      status.value = 'openedElsewhere'
      return
    }
    status.value = 'idle'
    closeReason.value = reason
  }

  function send(message: RoomClientMessage): boolean {
    return connection?.send(message) ?? false
  }

  function changeNickname(nickname: string) {
    nicknameError.value = ''
    if (send({
      type: 'changeName',
      data: { nickname },
    })) {
      lastNameRequest = { of: 'nickname', name: nickname }
    }
  }

  function createTeam(name: string) {
    teamNameError.value = ''
    if (send({
      type: 'createTeam',
      data: { name },
    })) {
      lastNameRequest = { of: 'team', name }
    }
  }

  function joinTeam(teamId: string) {
    send({
      type: 'joinTeam',
      data: { teamId },
    })
  }

  function leaveTeam() {
    send({ type: 'leaveTeam' })
  }

  function removeTeam(teamId: string) {
    send({
      type: 'removeTeam',
      data: { teamId },
    })
  }

  function answer(text: string) {
    const game = room.value?.game
    if (game && send({
      type: 'answer',
      data: { gameId: game.gameId, roundNumber: game.roundNumber, text },
    })) {
      sentAnswer.value = text
    }
  }

  /** Shows this state of the game to the players, `null` takes them back to the lobby. */
  function publishGame(game: GameState | null) {
    send({ type: 'publishGame', data: game })
  }

  function teamName(teamId: string | null) {
    return room.value?.teams.find(team => team.id === teamId)?.name
  }

  /** `false` when the server cannot be told. Then the session stays, so that the player can come back and try again. */
  function endStay(message: RoomClientMessage): boolean {
    if (!roomId.value || !send(message))
      return false
    forgetSession(roomId.value)
    disconnect()
    return true
  }

  function leave() {
    return endStay({ type: 'leave' })
  }

  function closeRoom() {
    return endStay({ type: 'closeRoom' })
  }

  return {
    status,
    roomId,
    playerId,
    role,
    room,
    answers,
    sentAnswer,
    closeReason,
    nicknameError,
    teamNameError,
    serverError,
    isConnected,
    self,
    isLobby,
    hasTeamAnswered,
    hostedRoomId,
    create,
    enter,
    disconnect,
    changeNickname,
    createTeam,
    joinTeam,
    leaveTeam,
    removeTeam,
    answer,
    publishGame,
    teamName,
    leave,
    closeRoom,
  }
})
