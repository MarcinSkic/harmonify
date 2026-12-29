import type { LocalGameSettings } from '@/db/schemas'
import { ImageOff } from '@lucide/vue'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { NumberField } from '@/components/ui/number-field'
import { defaultLocalGameSettings } from '@/lib/gameSettings'
import { clearSession, setSession } from '@/services/navidrome'
import ScoringForm from '../ScoringForm.vue'

const RED = 'red'
const BLUE = 'blue'

/** Red's round for 10 points with a bonus of 5: "Half+Bonus" is worth as much as "Full". */
function mountForm(settings: Partial<LocalGameSettings> = {}, category?: { displayName: string, points?: number }, coverArt?: string) {
  return mount(ScoringForm, {
    props: {
      track: {
        id: 'song-1',
        name: 'Song',
        artists: ['Artist'],
        albumName: 'Album',
        coverArt,
        audioUrl: '',
        durationMs: 0,
        playbackRange: null,
      },
      teams: [RED, BLUE].map(id => ({
        id,
        name: id,
        score: 0,
        roundScores: [],
        disabled: false,
      })),
      currentTeamId: RED,
      category,
      settings: {
        ...defaultLocalGameSettings(),
        saveGame: false,
        partialPoints: 5,
        ...settings,
      },
    },
  })
}

function mountCategoryForm() {
  return mountForm({ gameMode: 'category' }, { displayName: 'The 80s', points: 10 })
}

type Form = ReturnType<typeof mountForm>

function shortcuts(form: Form, team: string) {
  return form.findAllComponents(NumberField)[[RED, BLUE].indexOf(team)]
    .element
    .parentElement!
    .querySelectorAll('button[aria-pressed]') as NodeListOf<HTMLButtonElement>
}

async function press(form: Form, team: string, label: string) {
  const button = [
    ...shortcuts(form, team),
  ].find(el => el.textContent!.trim() === label)!
  button.click()
  await form.vm.$nextTick()
}

function pressed(form: Form, team: string) {
  return [
    ...shortcuts(form, team),
  ]
    .filter(el => el.getAttribute('aria-pressed') === 'true')
    .map(el => el.textContent!.trim())
}

async function typeScore(form: Form, team: string, points: string) {
  const input = form.get(`[data-testid="team-score-${team}"]`)
  await input.setValue(points)
  await input.trigger('blur')
}

async function submit(form: Form) {
  await form.findAll('button').find(button => button.text() === 'Next round')!.trigger('click')
  const [scores, answers] = form.emitted('submit')!.at(-1) as [Map<string, number>, Map<string, string>]
  return {
    scores: Object.fromEntries(scores),
    answers: Object.fromEntries(answers),
  }
}

describe('scoringForm', () => {
  afterEach(() => clearSession())

  it.each([
    {
      team: RED,
      label: 'Full',
      points: 10,
      answer: 'full',
    },
    {
      team: RED,
      label: 'Full+Bonus',
      points: 15,
      answer: 'full',
    },
    {
      team: RED,
      label: 'Bonus',
      points: 5,
      answer: 'artist',
    },
    {
      team: BLUE,
      label: 'Half',
      points: 5,
      answer: 'takeover',
    },
    {
      team: BLUE,
      label: 'Half+Bonus',
      points: 10,
      answer: 'takeover',
    },
    {
      team: BLUE,
      label: 'Bonus',
      points: 5,
      answer: 'artist',
    },
  ])('submits $answer and $points points for $label of $team', async ({ team, label, points, answer }) => {
    const form = mountCategoryForm()
    await press(form, team, label)

    expect(pressed(form, team)).toEqual([label])
    expect(await submit(form)).toEqual({
      scores: { [RED]: 0, [BLUE]: 0, [team]: points },
      answers: { [team]: answer },
    })
  })

  it('offers the full points to every team in a random round', async () => {
    const form = mountForm({ gameMode: 'random', standardPoints: 10 })
    await press(form, RED, 'Bonus')
    await press(form, BLUE, 'Full')

    expect(await submit(form)).toEqual({
      scores: { [RED]: 5, [BLUE]: 10 },
      answers: { [RED]: 'artist', [BLUE]: 'full' },
    })
  })

  it('has no shortcuts for a track without a worth', () => {
    expect(shortcuts(mountForm({ gameMode: 'category' }), RED)).toHaveLength(0)
  })

  it('keeps the shortcut when the points are corrected', async () => {
    const form = mountCategoryForm()
    await press(form, BLUE, 'Half+Bonus')
    await typeScore(form, BLUE, '9')

    expect(pressed(form, BLUE)).toEqual(['Half+Bonus'])
    expect(await submit(form)).toMatchObject({
      scores: { [BLUE]: 9 },
      answers: { [BLUE]: 'takeover' },
    })
  })

  it('forgets the shortcut when the points are zeroed', async () => {
    const form = mountCategoryForm()
    await press(form, BLUE, 'Half')
    await typeScore(form, BLUE, '0')
    expect(pressed(form, BLUE)).toEqual([])

    await typeScore(form, BLUE, '7')
    expect(await submit(form)).toEqual({
      scores: { [RED]: 0, [BLUE]: 7 },
      answers: {},
    })
  })

  it('replaces the big album cover of the scoring form with the placeholder when it fails', async () => {
    setSession({
      baseUrl: 'http://192.168.1.10:4533',
      username: 'admin',
      subsonicSalt: 'c19b2d',
      subsonicToken: 'token',
      jwt: 'jwt',
      serverVersion: '0.63.2',
    })
    const wrapper = mountForm({}, undefined, 'cover-1')
    expect(wrapper.findAll('img')).toHaveLength(1)
    expect(wrapper.findComponent(ImageOff).exists()).toBe(false)

    // The small cover next to the title takes over, and fails just the same.
    await wrapper.get('img').trigger('error')
    await wrapper.get('img').trigger('error')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.findComponent(ImageOff).exists()).toBe(true)
  })
})

it('has the answer of a team next to its points, with its place, and nothing without one', async () => {
  const form = mountForm()
  expect(form.find('[data-testid^="team-answer"]').exists()).toBe(false)

  await form.setProps({
    roomAnswers: [
      {
        teamId: 'other',
        playerId: '1',
        nickname: 'Ann',
        text: 'Africa',
      },
      {
        teamId: BLUE,
        playerId: '2',
        nickname: 'Bob',
        text: 'a'.repeat(200),
      },
    ],
  })
  expect(form.find(`[data-testid="team-answer-${RED}"]`).exists()).toBe(false)
  const answer = form.get(`[data-testid="team-answer-${BLUE}"]`).text()
  expect(answer).toContain('2.')
  expect(answer).toContain('a'.repeat(200))
  expect(answer).toContain('Bob')
})

it('gives a team out of turn the percent of the game', async () => {
  const form = mountForm({ gameMode: 'category', outOfTurnPercent: 25 }, { displayName: 'The 80s', points: 10 })
  const labels = (team: string) => [
    ...shortcuts(form, team),
  ].map(el => el.textContent!.trim())
  expect(labels(RED)).toEqual(['Full', 'Full+Bonus', 'Bonus'])
  expect(labels(BLUE)).toEqual(['25%', '25%+Bonus', 'Bonus'])

  await press(form, RED, 'Full')
  await press(form, BLUE, '25%')
  expect(await submit(form)).toEqual({
    scores: { [RED]: 10, [BLUE]: 3 },
    answers: { [RED]: 'full', [BLUE]: 'takeover' },
  })
  await press(form, BLUE, '25%+Bonus')
  expect((await submit(form)).scores[BLUE]).toBe(8)
})
