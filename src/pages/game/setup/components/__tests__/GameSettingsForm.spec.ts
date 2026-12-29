import type { VueWrapper } from '@vue/test-utils'
import type { LocalGameSettings } from '@/db/schemas'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defaultLocalGameSettings } from '@/lib/gameSettings'
import GameSettingsForm from '../GameSettingsForm.vue'

let wrapper: VueWrapper | null = null

function mountForm(settings: Partial<LocalGameSettings> = {}, props: Partial<InstanceType<typeof GameSettingsForm>['$props']> = {}) {
  wrapper = mount(GameSettingsForm, {
    props: {
      settings: {
        ...defaultLocalGameSettings(),
        saveGame: true,
        ...settings,
      },
      hasContest: false,
      changedSettings: [],
      contestId: null,
      totalTracks: 5,
      poolBeforeLimits: 8,
      coverageReport: null,
      tagsError: null,
      poolUnavailable: false,
      previewCoverage: {
        total: 0,
        ready: 0,
        pending: 0,
        failed: 0,
      },
      ...props,
    },
    attachTo: document.body,
  })
}

function labels(): string[] {
  return wrapper!.findAll('label').map(label => label.text())
}

function button(text: string) {
  return wrapper!.findAll('button').find(candidate => candidate.text() === text)!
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

describe('gameSettingsForm', () => {
  it('shows the fields of the picked game mode', async () => {
    mountForm()
    expect(labels()).toContain('Standard points')
    expect(labels()).not.toContain('Category limits')
    expect(wrapper!.text()).not.toContain('Chosen by the host')

    await button('Categories').trigger('click')
    expect(wrapper!.emitted('changeHostSettings')).toEqual([
      [
        { gameMode: 'category' },
      ],
    ])

    wrapper!.unmount()
    mountForm({ gameMode: 'category' })
    expect(labels()).toEqual(expect.arrayContaining(['Contest', 'Coverage', 'Category limits']))
    expect(labels()).not.toContain('Standard points')
    expect(labelled('Contest').attributes('role')).toBe('combobox')
    expect(wrapper!.text()).toContain('Chosen by the host, not part of a contest')
  })

  it('tells the settings a contest can carry from those of the host', async () => {
    mountForm({ maxRounds: 10 })

    await labelled('Rounds').trigger('keydown', { key: 'ArrowUp' })
    await labelled('Standard points').trigger('keydown', { key: 'ArrowUp' })
    await labelled('Host sees answer').trigger('click')
    await labelled('Save game results').trigger('click')

    expect(wrapper!.emitted('change')).toEqual([
      [
        { maxRounds: 11 },
      ],
    ])
    expect(wrapper!.emitted('changeHostSettings')).toEqual([
      [
        { standardPoints: 11 },
      ],
      [
        { hostSeesAnswer: true },
      ],
      [
        { saveGame: false },
      ],
    ])
  })

  it('has the settings of a room only there', async () => {
    const settings = { gameMode: 'category', answersOnDevices: true, outOfTurnPercent: 25 } as const
    mountForm(settings)
    expect(labels()).not.toContain('Players answer on their devices')
    expect(labels()).not.toContain('Points out of turn')

    wrapper!.unmount()
    mountForm(settings, { inRoom: true })
    await labelled('Players answer on their devices').trigger('click')
    await labelled('Points out of turn').trigger('keydown', { key: 'ArrowUp' })
    expect(wrapper!.emitted('changeHostSettings')).toEqual([
      [
        { answersOnDevices: false },
      ],
      [
        { outOfTurnPercent: 26 },
      ],
    ])

    wrapper!.unmount()
    mountForm({ answersOnDevices: false }, { inRoom: true })
    expect(labels()).toContain('Players answer on their devices')
    expect(labels()).not.toContain('Points out of turn')
  })

  it('marks and counts the changed settings, and keeps the focus after a reset', async () => {
    mountForm({ gameMode: 'category' }, {
      hasContest: true,
      changedSettings: ['trackDuration', 'partialPoints'],
    })
    const dots = () => wrapper!.findAll('[aria-label="Changed from the contest"]')
    const status = () => wrapper!.find('[role="status"]')

    expect(status().text()).toBe('2 settings changed')
    expect(dots().map(dot => dot.element.parentElement!.textContent!.trim())).toEqual(['Track duration', 'Partial points (bonus)'])

    await wrapper!.setProps({
      changedSettings: ['trackDuration'],
    })
    expect(status().text()).toBe('1 setting changed')

    const reset = button('Reset to contest defaults')
    ;(reset.element as HTMLElement).focus()
    const click = reset.trigger('click')
    expect(wrapper!.emitted('resetToContest')).toHaveLength(1)
    await wrapper!.setProps({ changedSettings: [] })
    await click

    expect(status().text()).toBe('Settings from this contest')
    expect(button('Reset to contest defaults')).toBeUndefined()
    expect(dots()).toHaveLength(0)
    expect(document.activeElement).toBe(status().element)
  })

  it('says nothing about a picked contest that is gone', () => {
    mountForm({ gameMode: 'category' }, {
      contestId: crypto.randomUUID(),
      hasContest: false,
    })
    expect(wrapper!.find('[role="status"]').exists()).toBe(false)
  })

  it('compares the rounds with the pool', () => {
    mountForm({ maxRounds: 10 })
    expect(wrapper!.text()).toContain('5 tracks')
    expect(wrapper!.text()).toContain('8 → 5 tracks after value limits')
    expect(wrapper!.text()).toContain('Pool holds fewer tracks than the planned number of rounds.')
  })
})
