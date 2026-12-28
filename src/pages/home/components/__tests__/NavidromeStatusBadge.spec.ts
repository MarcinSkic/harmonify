import type { VueWrapper } from '@vue/test-utils'
import type { NavidromeStatus } from '@/stores/navidrome'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { clearSession, setSession } from '@/services/navidrome'
import { useNavidromeStore } from '@/stores'
import NavidromeStatusBadge from '../NavidromeStatusBadge.vue'

vi.mock('vue-router', async importOriginal => ({
  ...await importOriginal<typeof import('vue-router')>(),
  useRouter: () => ({
    push: vi.fn(),
  }),
}))

const ADDRESS = 'localhost:4533'
const FULL_LABEL = 'localhost:4533 · 0.64.2 (10114574)'

let wrapper: VueWrapper | null = null

async function mountBadge(status: NavidromeStatus) {
  useNavidromeStore().status = status
  wrapper = mount(NavidromeStatusBadge, { attachTo: document.body })
  // The hover and focus listeners are attached a tick after mounting.
  await nextTick()
  return wrapper
}

describe('navidromeStatusBadge', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    setSession({
      baseUrl: 'http://localhost:4533',
      username: 'admin',
      subsonicSalt: 'c19b2d',
      subsonicToken: 'token',
      jwt: 'jwt',
      serverVersion: '0.64.2 (10114574)',
    })
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    clearSession()
  })

  it('shows the version and the build id only while hovered', async () => {
    const badge = await mountBadge('connected')
    expect(badge.text()).toBe(ADDRESS)

    await badge.trigger('mouseenter')
    expect(badge.text()).toBe(FULL_LABEL)

    await badge.trigger('mouseleave')
    expect(badge.text()).toBe(ADDRESS)
  })

  it('shows them while the main button has keyboard focus', async () => {
    const badge = await mountBadge('connected')
    const button = badge.get('button').element

    button.focus()
    await nextTick()
    expect(badge.text()).toBe(FULL_LABEL)

    button.blur()
    await nextTick()
    expect(badge.text()).toBe(ADDRESS)
  })

  it.each([
    { status: 'connecting', label: 'Connecting...' },
    { status: 'expired', label: 'Session expired' },
    { status: 'disconnected', label: 'Not connected' },
  ] as const)('keeps "$label" when hovered', async ({ status, label }) => {
    const badge = await mountBadge(status)
    expect(badge.text()).toBe(label)

    await badge.trigger('mouseenter')
    expect(badge.text()).toBe(label)
  })
})
