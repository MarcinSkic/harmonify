import type { VueWrapper } from '@vue/test-utils'
import type { Component } from 'vue'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { toast } from 'vue-sonner'
import { PinInput } from '@/components/ui/pin-input'
import { FakeWebSocket, installFakeWebSocket } from '@/services/__tests__/fakeWebSocket'
import { useNavidromeStore, useRoomStore } from '@/stores'
import CreateRoom from '../CreateRoom.vue'
import JoinRoom from '../JoinRoom.vue'

const push = vi.hoisted(() => vi.fn())
vi.mock('vue-router', async importOriginal => ({
  ...await importOriginal<typeof import('vue-router')>(),
  useRouter: () => ({ push }),
  RouterLink: RouterLinkStub,
}))

let wrapper: VueWrapper | null = null

function mountPart(part: Component) {
  wrapper = mount(part, { attachTo: document.body })
  return wrapper
}

beforeEach(() => {
  push.mockClear()
  localStorage.clear()
  sessionStorage.clear()
  installFakeWebSocket()
  setActivePinia(createPinia())
  useNavidromeStore().status = 'connected'
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  useRoomStore().disconnect()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('creates a room and opens its setup', async () => {
  await mountPart(CreateRoom).get('button').trigger('click')
  await flushPromises()
  FakeWebSocket.last.join({ isHost: true })
  await flushPromises()
  expect(push).toHaveBeenCalledExactlyOnceWith({
    name: 'roomHostSetup',
    params: { id: '1234' },
  })
})

it('creates no room without Navidrome', async () => {
  const reported = vi.spyOn(toast, 'error')
  useNavidromeStore().status = 'disconnected'
  await mountPart(CreateRoom).get('button').trigger('click')
  await flushPromises()
  expect(FakeWebSocket.sockets).toEqual([])
  expect(reported).toHaveBeenCalledExactlyOnceWith('Connect to Navidrome first')
  expect(useNavidromeStore().connectDialogOpen).toBe(true)
})

it('says that the server is down, and lets try again', async () => {
  const reported = vi.spyOn(toast, 'error')
  const create = mountPart(CreateRoom)
  await create.get('button').trigger('click')
  await flushPromises()
  FakeWebSocket.last.drop()
  await flushPromises()
  expect(reported).toHaveBeenCalledExactlyOnceWith('Couldn\'t connect to the room server')
  expect(create.get('button').attributes('disabled')).toBeUndefined()
})

it('leads a host back to their room instead', async () => {
  void useRoomStore().enter('1234')
  FakeWebSocket.last.join({ isHost: true })
  useRoomStore().disconnect()

  const link = mountPart(CreateRoom).getComponent(RouterLinkStub)
  expect(link.text()).toBe('Return to room 1234')
  expect(link.props('to')).toEqual({
    name: 'roomHostSetup',
    params: { id: '1234' },
  })
})

it('joins a room, or says there is none', async () => {
  const join = mountPart(JoinRoom)
  join.getComponent(PinInput).vm.$emit('update:modelValue', ['1', '2', '3', '4'])
  await join.get('form').trigger('submit')
  await join.get('form').trigger('submit')
  expect(FakeWebSocket.sockets).toHaveLength(1)
  FakeWebSocket.last.drop(4004)
  await flushPromises()
  expect(join.get('[role="alert"]').text()).toBe('No room with such id')

  await join.get('form').trigger('submit')
  FakeWebSocket.last.join()
  await flushPromises()
  expect(push).toHaveBeenCalledExactlyOnceWith({
    name: 'room',
    params: { id: '1234' },
  })
})
