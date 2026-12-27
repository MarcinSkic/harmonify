import type { VueWrapper } from '@vue/test-utils'
import type { ContestSettings } from '@/db/schemas'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { contestSettingsSchema } from '@/db/schemas'
import { resolveContestSettings } from '@/lib/gameSettings'
import GameSettingsFields from '../GameSettingsFields.vue'

let wrapper: VueWrapper | null = null

function mountFields(settings: Partial<ContestSettings> = {}, showCategoryLimit = true) {
  wrapper = mount(GameSettingsFields, {
    props: {
      settings: resolveContestSettings(settings),
      showCategoryLimit,
    },
    attachTo: document.body,
  })
  return wrapper
}

function labels(): string[] {
  return wrapper!.findAll('label').map(label => label.text())
}

/** The control a label points at. */
function labelled(text: string) {
  const label = wrapper!.findAll('label').find(candidate => candidate.text() === text)!
  return wrapper!.find(`[id="${label.attributes('for')}"]`)
}

function button(text: string) {
  return wrapper!.findAll('button').find(candidate => candidate.text() === text)!
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('gameSettingsFields', () => {
  it('shows the random start range only for a random start, and category limits only when asked to', async () => {
    mountFields()
    expect(labels()).toEqual([
      'Rounds',
      'Track duration',
      'Category limits',
      'Track start',
      'Random start range',
      'Partial points (bonus)',
      'Leaderboard duration',
      'Override track range',
      'Show track categories',
    ])

    await wrapper!.setProps({
      settings: resolveContestSettings({ trackStartMode: 'beginning' }),
      showCategoryLimit: false,
    })
    expect(labels()).not.toContain('Random start range')
    expect(labels()).not.toContain('Category limits')
  })

  it('names only the setting that changed', async () => {
    mountFields({ maxRounds: 12 })

    await labelled('Rounds').trigger('keydown', { key: 'ArrowUp' })
    await labelled('Track duration').trigger('keydown', { key: 'ArrowDown' })
    await labelled('Partial points (bonus)').trigger('keydown', { key: 'ArrowUp' })
    await labelled('Leaderboard duration').trigger('keydown', { key: 'ArrowUp' })
    await labelled('Override track range').trigger('click')
    await labelled('Show track categories').trigger('click')
    await button('Once each').trigger('click')
    await button('From start').trigger('click')
    // Already picked: nothing to change.
    await button('No limits').trigger('click')
    await button('Random').trigger('click')

    expect(wrapper!.emitted('change')).toEqual([
      [
        { maxRounds: 13 },
      ],
      [
        { trackDuration: 19 },
      ],
      [
        { partialPoints: 3 },
      ],
      [
        { breakDurationBetweenRounds: 4 },
      ],
      [
        { overridePlaybackRange: true },
      ],
      [
        { showTrackCategories: false },
      ],
      [
        { categoryLimit: 'once' },
      ],
      [
        { trackStartMode: 'beginning' },
      ],
    ])
  })

  it('switches the round limit off and on', async () => {
    mountFields({ maxRounds: 12 })
    const toggle = () => wrapper!.find('button[aria-label="No round limit"]')
    expect(toggle().attributes('aria-pressed')).toBe('false')
    await toggle().trigger('click')

    await wrapper!.setProps({
      settings: resolveContestSettings(),
    })
    expect(toggle().attributes('aria-pressed')).toBe('true')
    expect(wrapper!.text()).toContain('Until pool exhausted')
    await toggle().trigger('click')

    expect(wrapper!.emitted('change')).toEqual([
      [
        { maxRounds: null },
      ],
      [
        { maxRounds: 10 },
      ],
    ])
  })

  it('puts the previous number back into a cleared field', async () => {
    mountFields({ trackDuration: 15 })
    const input = () => labelled('Track duration').element as HTMLInputElement

    input().value = ''
    await labelled('Track duration').trigger('keydown', { key: 'Enter' })

    expect(input().value).toBe('15')
    expect(wrapper!.emitted('change')).toBeUndefined()
  })

  it('keeps the focus in a field cleared with Enter, and lets it go when the field is left', async () => {
    mountFields({ trackDuration: 15 })
    const input = () => labelled('Track duration').element as HTMLInputElement

    input().focus()
    input().value = ''
    await labelled('Track duration').trigger('keydown', { key: 'Enter' })
    await nextTick()
    expect(input().value).toBe('15')
    expect(document.activeElement).toBe(input())

    const next = labelled('Partial points (bonus)').element as HTMLInputElement
    input().value = ''
    next.focus()
    await nextTick()
    await nextTick()
    expect(input().value).toBe('15')
    expect(document.activeElement).toBe(next)
  })

  it('describes a changed control as changed, and only then', async () => {
    mountFields({ maxRounds: 12 })
    const described = () => wrapper!.findAll('[aria-describedby]').map(({ element }) => element)
    expect(described()).toHaveLength(0)

    await wrapper!.setProps({ changed: contestSettingsSchema.keyof().options })

    const dots = described().map(element => document.getElementById(element.getAttribute('aria-describedby')!))
    for (const dot of dots)
      expect(dot?.getAttribute('aria-label')).toBe('Changed from the contest')
    expect(new Set(dots).size).toBe(9)
    expect(described().map(element => element.getAttribute('role') ?? element.getAttribute('aria-label'))).toEqual([
      'spinbutton',
      'No round limit',
      'spinbutton',
      'group',
      'group',
      'group',
      'spinbutton',
      'spinbutton',
      'switch',
      'switch',
    ])
  })

  it('reports the range once per change, from thumbs that have names', async () => {
    mountFields()
    // The thumbs learn how many of them there are only once mounted.
    await nextTick()
    const thumbs = wrapper!.findAll('[role="slider"]')
    expect(thumbs.map(thumb => thumb.attributes('aria-label'))).toEqual(['Minimum', 'Maximum'])
    const group = thumbs[0].element.closest('[role="group"]')!
    expect(document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent).toBe('Random start range')

    await thumbs[0].trigger('focus')
    await thumbs[0].trigger('keydown', { key: 'ArrowRight' })

    expect(wrapper!.emitted('change')).toEqual([
      [
        {
          randomStartRange: [15, 90],
        },
      ],
    ])
    expect(wrapper!.text()).toContain('15% – 90%')
  })
})
