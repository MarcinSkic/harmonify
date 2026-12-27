import type { VueWrapper } from '@vue/test-utils'
import type { LocalGameSettings } from '@/db/schemas'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { reactive } from 'vue'
import { defaultLocalGameSettings } from '@/lib/gameSettings'
import LocalGameSettingsForm from '../LocalGameSettingsForm.vue'

let wrapper: VueWrapper | null = null

function mountForm(overrides: Partial<LocalGameSettings> = {}) {
  const settings = reactive<LocalGameSettings>({
    ...defaultLocalGameSettings(),
    saveGame: true,
    ...overrides,
  })
  wrapper = mount(LocalGameSettingsForm, {
    props: {
      'modelValue': settings,
      'contestId': null,
      'onUpdate:contestId': () => {},
      'totalTracks': 5,
      'poolBeforeLimits': 8,
      'coverageReport': null,
      'tagsError': null,
      'poolUnavailable': false,
      'previewCoverage': {
        total: 0,
        ready: 0,
        pending: 0,
        failed: 0,
      },
    },
    attachTo: document.body,
  })
  return settings
}

function labels(): string[] {
  return wrapper!.findAll('label').map(label => label.text())
}

function labelled(text: string) {
  const id = wrapper!.findAll('label').find(candidate => candidate.text() === text)!.attributes('for')
  return wrapper!.find(`[id="${id}"]`)
}

beforeEach(() => {
  setActivePinia(createPinia())
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('localGameSettingsForm', () => {
  it('shows the fields of the picked game mode', async () => {
    const settings = mountForm()
    expect(labels()).toContain('Standard points')
    expect(labels()).not.toContain('Category limits')

    await wrapper!.findAll('button').find(button => button.text() === 'Categories')!.trigger('click')

    expect(settings.gameMode).toBe('category')
    expect(labels()).toEqual(expect.arrayContaining(['Contest', 'Coverage', 'Category limits']))
    expect(labels()).not.toContain('Standard points')
  })

  it('writes every change into the settings of the game', async () => {
    const settings = mountForm({ maxRounds: 10 })

    await labelled('Rounds').trigger('keydown', { key: 'ArrowUp' })
    await labelled('Standard points').trigger('keydown', { key: 'ArrowUp' })
    await labelled('Host sees answer').trigger('click')
    await labelled('Save game results').trigger('click')

    expect(settings).toMatchObject({
      maxRounds: 11,
      standardPoints: 11,
      hostSeesAnswer: true,
      saveGame: false,
    })
  })

  it('compares the rounds with the pool', () => {
    mountForm({ maxRounds: 10 })
    expect(wrapper!.text()).toContain('5 tracks')
    expect(wrapper!.text()).toContain('8 → 5 tracks after value limits')
    expect(wrapper!.text()).toContain('Pool holds fewer tracks than the planned number of rounds.')
  })
})
