import { ImageOff } from '@lucide/vue'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { localGameSettingsSchema } from '@/db/schemas'
import ScoringForm from '@/pages/local/round/components/ScoringForm.vue'
import TrackDisplayWithCover from '@/pages/local/round/components/TrackDisplayWithCover.vue'
import { clearSession, setSession } from '@/services/navidrome'
import GameSourceTile from '../GameSourceTile.vue'

function connect(subsonicSalt = 'c19b2d') {
  setSession({
    baseUrl: 'http://192.168.1.10:4533',
    username: 'admin',
    subsonicSalt,
    subsonicToken: 'token',
    jwt: 'jwt',
    serverVersion: '0.63.2',
  })
}

function mountTrack(coverArt?: string) {
  return mount(TrackDisplayWithCover, {
    props: {
      coverArt,
      title: 'Song',
      artists: ['Artist'],
    },
  })
}

function coverParams(wrapper: ReturnType<typeof mount>): URLSearchParams {
  return new URL(wrapper.get('img').attributes('src')!).searchParams
}

describe('covers built from a saved cover id', () => {
  beforeEach(() => connect())

  it('builds the URL from the current session', () => {
    const src = mountTrack('cover-1').get('img').attributes('src')!

    expect(src).toMatch(/^http:\/\/192\.168\.1\.10:4533\/rest\/getCoverArt\.view\?/)
    expect(new URL(src).searchParams.get('id')).toBe('cover-1')
  })

  it('shows the placeholder without a cover id', () => {
    const wrapper = mountTrack()

    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.findComponent(ImageOff).exists()).toBe(true)
  })

  it('shows the placeholder without a session and the cover once connected', async () => {
    clearSession()
    const wrapper = mountTrack('cover-1')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.findComponent(ImageOff).exists()).toBe(true)

    connect()
    await nextTick()
    expect(wrapper.find('img').exists()).toBe(true)
  })

  it('shows the placeholder after a load error and tries again for another cover', async () => {
    const wrapper = mountTrack('cover-1')
    await wrapper.get('img').trigger('error')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.findComponent(ImageOff).exists()).toBe(true)

    await wrapper.setProps({ coverArt: 'cover-2' })
    expect(coverParams(wrapper).get('id')).toBe('cover-2')

    // A failure is not remembered per id: coming back is a fresh attempt too.
    await wrapper.setProps({ coverArt: 'cover-1' })
    expect(coverParams(wrapper).get('id')).toBe('cover-1')
  })

  it('asks for a small cover in a source tile and falls back to the placeholder', async () => {
    const wrapper = mount(GameSourceTile, {
      props: {
        source: { id: 'album-1', name: 'Album', coverArt: 'cover-1' },
      },
    })
    expect(coverParams(wrapper).get('size')).toBe('300')

    await wrapper.get('img').trigger('error')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.findComponent(ImageOff).exists()).toBe(true)
  })

  it('replaces the big album cover of the scoring form with the placeholder when it fails', async () => {
    const wrapper = mount(ScoringForm, {
      props: {
        track: {
          id: 'song-1',
          name: 'Song',
          artists: ['Artist'],
          albumName: 'Album',
          coverArt: 'cover-1',
          audioUrl: '',
          durationMs: 0,
          playbackRange: null,
        },
        teams: [],
        currentTeamId: undefined,
        settings: localGameSettingsSchema.parse({
          trackDuration: 30,
          gameMode: 'random',
          hostSeesAnswer: false,
          maxRounds: null,
        }),
      },
    })
    expect(wrapper.findAll('img')).toHaveLength(1)
    expect(wrapper.findComponent(ImageOff).exists()).toBe(false)

    // The small cover next to the title takes over, and fails just the same.
    await wrapper.get('img').trigger('error')
    await wrapper.get('img').trigger('error')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.findComponent(ImageOff).exists()).toBe(true)
  })
})
