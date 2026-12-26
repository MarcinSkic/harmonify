import type { Page } from '@playwright/test'
import type { FakeAlbum } from './fakeNavidrome'
import { Buffer } from 'node:buffer'
import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { FAKE_NAVIDROME_URL, FAKE_NAVIDROME_USER, installFakeNavidrome } from './fakeNavidrome'

/** The leaderboard between rounds moves on by itself after 3 s, so the next screen needs longer. */
const AFTER_LEADERBOARD = { timeout: 10_000 }

const ALBUM: FakeAlbum = {
  id: 'album-1',
  name: 'E2E Album',
  songs: [
    {
      id: 'song-1',
      title: 'Easy Action Song',
      artist: 'Artist 1',
      tags: {
        difficulty: ['easy'],
        genre: ['action'],
      },
    },
    {
      id: 'song-2',
      title: 'Hard Drama Song',
      artist: 'Artist 2',
      tags: {
        difficulty: ['hard'],
        genre: ['drama'],
      },
    },
  ],
}
/** Matches no category, so a category game must never deal it. */
const UNTAGGED_SONG = { id: 'song-3', title: 'Untagged Song', artist: 'Artist 3' }

function category(displayName: string, field: string, value: string, multiplier: number) {
  return {
    displayName,
    multiplier,
    match: {
      all: [
        {
          is: { [field]: value },
        },
      ],
    },
  }
}

const CONTEST_NAME = 'E2E Contest'
const CONTEST = [
  {
    name: CONTEST_NAME,
    basePoints: 40,
    dimensions: [
      {
        name: 'Difficulty',
        optional: true,
        skipMultiplier: 3,
        categories: [
          category('Easy', 'difficulty', 'easy', 0.5),
          category('Hard', 'difficulty', 'hard', 2),
        ],
      },
      {
        name: 'Genre',
        categories: [
          category('Action', 'genre', 'action', 1),
          category('Drama', 'genre', 'drama', 1),
        ],
      },
    ],
  },
]

let unhandledRequests: string[]
let pageErrors: string[]

async function openHome(page: Page, albums: FakeAlbum[]) {
  unhandledRequests = await installFakeNavidrome(page, albums)
  await page.goto('/')

  // A first visit opens the connect dialog on its own.
  const dialog = page.getByRole('dialog', { name: 'Connect Navidrome' })
  await dialog.getByLabel('Server address').fill(FAKE_NAVIDROME_URL)
  await dialog.getByLabel('Username').fill(FAKE_NAVIDROME_USER)
  await dialog.getByLabel('Password').fill('secret')
  await dialog.getByRole('button', { name: 'Connect' }).click()
  await expect(dialog).toBeHidden()
}

/** Through the UI rather than IndexedDB, so the test does not depend on the database schema. */
async function importContest(page: Page) {
  await page.getByRole('link', { name: 'Contests' }).click()
  await expect(page).toHaveURL(/\/contests$/)
  await page.locator('input[type=file]').setInputFiles({
    name: 'contest.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(CONTEST)),
  })
  await expect(page.getByText('Imported 1 sets')).toBeVisible()
  await expect(page.getByText('4 categories · 2 dimensions')).toBeVisible()

  await page.goBack()
}

/** Renames a category of the imported contest and multiplies what it is worth. */
async function editCategory(page: Page, from: string, to: string, multiplier: string) {
  await page.goto('/contests')
  await page.getByRole('button', { name: CONTEST_NAME }).click()
  await page.getByTestId(/^dimension-/).locator('div', { hasText: from }).filter({
    has: page.getByRole('button', { name: 'Edit category' }),
  }).last().getByRole('button', { name: 'Edit category' }).click()

  const dialog = page.getByRole('dialog', { name: 'Edit category' })
  await expect(dialog.getByLabel('Display name')).toHaveValue(from)
  await dialog.getByLabel('Display name').fill(to)
  await dialog.getByLabel('Points multiplier').fill(multiplier)
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText(to)).toBeVisible()
  await expect(page.getByText(`×${multiplier}`)).toBeVisible()
}

async function openSetup(page: Page) {
  await page.getByRole('button', { name: 'Play' }).click()
  await page.getByRole('link', { name: 'New local' }).click()
  await expect(page).toHaveURL(/\/local\/setup$/)

  await page.getByRole('button', { name: ALBUM.name }).click()
  await page.getByPlaceholder('Team 1').fill('Red')
  await page.getByRole('button', { name: 'Add team' }).click()
  await page.getByPlaceholder('Team 2').fill('Blue')
}

async function startGame(page: Page) {
  await page.getByRole('button', { name: 'Play!' }).click()
  await expect(page).toHaveURL(/\/local\/.+\/round$/)
}

async function listenAndShowAnswer(page: Page) {
  const showAnswer = page.getByRole('button', { name: 'Show answer' })
  // The host must not reveal a track nobody has heard yet.
  await expect(showAnswer).toBeDisabled()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => page.locator('audio').evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0)
  await showAnswer.click()
}

async function submitScores(page: Page, scores: { Red: number, Blue: number }) {
  for (const [team, score] of Object.entries(scores))
    await expect(page.getByTestId(`team-score-${team}`)).toHaveValue(String(score))
  await page.getByRole('button', { name: 'Next round' }).click()
}

/** The shortcut buttons under one team's score, e.g. "Full" or "Half+Bonus". */
function scoreShortcut(page: Page, team: string, name: string) {
  return page.locator('div', {
    has: page.getByTestId(`team-score-${team}`),
  })
    .filter({
      has: page.getByRole('button', { name, exact: true }),
    })
    .last()
    .getByRole('button', { name, exact: true })
}

async function expectResult(page: Page, standings: RegExp, rounds: string[]) {
  await expect(page.getByRole('tabpanel')).toContainText(standings)
  await expect(page.getByRole('tabpanel')).toContainText(ALBUM.name)

  await page.getByRole('tab', { name: 'Rounds' }).click()
  for (const text of rounds)
    await expect(page.getByRole('tabpanel')).toContainText(text)
}

/** The same result, read back from the saved history instead of the finished game. */
async function expectSavedResult(page: Page, info: string, standings: RegExp, rounds: string[]) {
  await page.getByRole('button', { name: 'Back to menu' }).click()
  await page.getByRole('link', { name: 'History' }).click()
  await page.getByText(info).click()
  await expect(page).toHaveURL(/\/results\/.+$/)
  await expectResult(page, standings, rounds)
  await expectCoversWithoutCredentials(page)
}

/** On the "Rounds" tab of a saved result: covers load, yet the exported file cannot sign anyone in. */
async function expectCoversWithoutCredentials(page: Page) {
  const covers = page.getByRole('img', { name: 'Album cover' })
  await expect(covers).toHaveCount(ALBUM.songs.length)
  for (const cover of await covers.all())
    await expect.poll(() => cover.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0)

  const credentials = new URL((await covers.first().getAttribute('src'))!).searchParams
  const token = credentials.get('t')
  const salt = credentials.get('s')
  expect(token).toBeTruthy()
  expect(salt).toBeTruthy()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JSON' }).click()
  const exported = await readFile(await (await downloadPromise).path(), 'utf8')

  const cover = { coverArt: ALBUM.id }
  expect(JSON.parse(exported)).toMatchObject({
    selectedPlaylists: [cover],
    rounds: ALBUM.songs.map(() => cover),
  })
  for (const secret of [
    FAKE_NAVIDROME_USER,
    new URL(FAKE_NAVIDROME_URL).host,
    token,
    salt,
  ])
    expect(exported).not.toContain(secret)
  expect(exported).not.toMatch(/[?&][ust]=/)
}

test.describe('Local mode', () => {
  test.beforeEach(({ page }) => {
    pageErrors = []
    page.on('pageerror', error => pageErrors.push(error.message))
  })

  test.afterEach(() => {
    expect(unhandledRequests).toEqual([])
    expect(pageErrors).toEqual([])
  })

  test('plays a random game from setup to the saved result', async ({ page }) => {
    await openHome(page, [ALBUM])
    await openSetup(page)
    await startGame(page)

    await expect(page.getByText('Round 1')).toBeVisible()
    await listenAndShowAnswer(page)
    await scoreShortcut(page, 'Red', 'Full').click()
    await scoreShortcut(page, 'Blue', 'Bonus').click()
    await submitScores(page, { Red: 10, Blue: 2 })

    await expect(page.getByText('Round 2')).toBeVisible(AFTER_LEADERBOARD)
    await listenAndShowAnswer(page)
    await scoreShortcut(page, 'Red', 'Full+Bonus').click()
    await submitScores(page, { Red: 12, Blue: 0 })

    // Two tracks in the pool, so the game ends by itself after the second round.
    await expect(page).toHaveURL(/\/local\/.+\/result$/, AFTER_LEADERBOARD)
    const standings = /Red\s*22\s*Blue\s*2(?!\d)/
    const rounds = ALBUM.songs.map(song => song.title)
    await expectResult(page, standings, rounds)
    await expectSavedResult(page, '2 rounds · random', standings, rounds)
  })

  test('plays a category game with dimensions and resumes it after a reload', async ({ page }) => {
    await openHome(page, [
      {
        ...ALBUM,
        songs: [...ALBUM.songs, UNTAGGED_SONG],
      },
    ])
    await importContest(page)
    await openSetup(page)
    await page.getByRole('button', { name: 'Categories', exact: true }).click()
    await page.getByRole('combobox').filter({ hasText: 'Select a category set' }).click()
    await page.getByRole('option', { name: CONTEST_NAME }).click()
    await startGame(page)

    // Round 1, Red: a category in both dimensions, 40 × 2 × 1.
    const play = page.getByTestId('play-combination')
    await expect(play).toBeDisabled()
    await page.getByRole('button', { name: /Hard/ }).click()
    // No track is both hard and action.
    await expect(page.getByRole('button', { name: /Action/ })).toHaveAttribute('aria-disabled', 'true')
    await page.getByRole('button', { name: /Drama/ }).click()
    await expect(play).toHaveText(/Play\s*80/)
    await play.click()

    await expect(page.getByText('Hard · Drama')).toBeVisible()
    await listenAndShowAnswer(page)
    await expect(page.getByText('Hard Drama Song')).toBeVisible()
    await scoreShortcut(page, 'Red', 'Full').click()
    await scoreShortcut(page, 'Blue', 'Half+Bonus').click()
    await submitScores(page, { Red: 80, Blue: 42 })

    // Round 2, Blue: the optional dimension left to chance, 40 × 3 × 1.
    await expect(page.getByText('Round 2')).toBeVisible(AFTER_LEADERBOARD)
    await page.getByRole('button', { name: /Random/ }).click()
    await page.getByRole('button', { name: /Action/ }).click()
    await expect(play).toHaveText(/Play\s*120/)
    await play.click()
    await expect(page.getByText('? · Action')).toBeVisible()

    // The game owns a copy of its categories: neither the name nor the 120 points below may change.
    const gameUrl = page.url()
    await editCategory(page, 'Action', 'Renamed', '7')
    await page.goto(gameUrl)
    await expect(page.getByText('? · Action')).toBeVisible()

    await page.reload()
    await expect(page.getByText('Round 2')).toBeVisible()
    await expect(page.getByText('? · Action')).toBeVisible()
    await listenAndShowAnswer(page)
    await expect(page.getByText('Easy Action Song')).toBeVisible()
    await scoreShortcut(page, 'Blue', 'Full').click()
    await submitScores(page, { Red: 0, Blue: 120 })

    // The untagged track is still unplayed, but no category can deal it.
    await expect(page).toHaveURL(/\/local\/.+\/result$/, AFTER_LEADERBOARD)
    const standings = /Blue\s*162\s*Red\s*80(?!\d)/
    const rounds = [
      'Hard · Drama',
      'Hard Drama Song',
      '? · Action',
      'Easy Action Song',
    ]
    await expectResult(page, standings, rounds)
    await expectSavedResult(page, '2 rounds · category', standings, rounds)
  })
})
