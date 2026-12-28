import type { Page } from '@playwright/test'
import type { FakeAlbum } from './fakeNavidrome'
import { Buffer } from 'node:buffer'
import { expect } from '@playwright/test'
import { FAKE_NAVIDROME_URL, FAKE_NAVIDROME_USER, installFakeNavidrome } from './fakeNavidrome'

/** A category of an exported contest, matching one value of one field. */
export function category(displayName: string, field: string, value: string, multiplier: number) {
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

/** Signs in to the fake Navidrome. Returns the requests it had no answer for, as they come. */
export async function openHome(page: Page, albums: FakeAlbum[]): Promise<string[]> {
  const unhandledRequests = await installFakeNavidrome(page, albums)
  await page.goto('/')

  // A first visit opens the connect dialog on its own.
  const dialog = page.getByRole('dialog', { name: 'Connect Navidrome' })
  await dialog.getByLabel('Server address').fill(FAKE_NAVIDROME_URL)
  await dialog.getByLabel('Username').fill(FAKE_NAVIDROME_USER)
  await dialog.getByLabel('Password').fill('secret')
  await dialog.getByRole('button', { name: 'Connect' }).click()
  await expect(dialog).toBeHidden()
  return unhandledRequests
}

/** On the list of contests. Through the UI rather than IndexedDB, so the test does not depend on the database schema. */
export async function importContest(page: Page, contest: object) {
  await page.locator('input[type=file]').setInputFiles({
    name: 'contest.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify([contest])),
  })
  await expect(page.getByText('Imported 1 contest')).toBeVisible()
}

/** Picks the album and two teams, Red and Blue. */
export async function openSetup(page: Page, album: FakeAlbum) {
  await page.getByRole('button', { name: 'Play' }).click()
  await page.getByRole('link', { name: 'New local' }).click()
  await expect(page).toHaveURL(/\/local\/setup$/)

  await page.getByRole('button', { name: album.name }).click()
  await page.getByPlaceholder('Team 1').fill('Red')
  await page.getByRole('button', { name: 'Add team' }).click()
  await page.getByPlaceholder('Team 2').fill('Blue')
}

/** On the setup screen, in either game mode. */
export async function pickContest(page: Page, name: string) {
  await page.getByRole('button', { name: 'Categories', exact: true }).click()
  await page.getByRole('combobox', { name: 'Contest' }).click()
  await page.getByRole('option', { name }).click()
}

export async function startGame(page: Page) {
  await page.getByRole('button', { name: 'Play!' }).click()
  await expect(page).toHaveURL(/\/local\/.+\/round$/)
}

/** Every row of a table, read from the database itself. */
async function storedRows<Row>(page: Page, table: string): Promise<Row[]> {
  return page.evaluate(table => new Promise<Row[]>((resolve, reject) => {
    const opening = indexedDB.open('harmonify')
    opening.onerror = () => reject(opening.error)
    opening.onsuccess = () => {
      const reading = opening.result.transaction(table).objectStore(table).getAll()
      reading.onerror = () => reject(reading.error)
      reading.onsuccess = () => {
        opening.result.close()
        resolve(reading.result)
      }
    }
  }), table)
}

/** The settings of the only game in the database, since no screen shows most of them. */
export async function storedGameSettings(page: Page): Promise<unknown> {
  const [game] = await storedRows<{ settings: unknown }>(page, 'localGames')
  return game?.settings
}

/**
 * Waits until the track of the round is saved. The screen shows a pick before it is stored, and
 * `page.goto` or `page.reload` right after it would cut the write off.
 */
export async function waitForStoredTrack(page: Page) {
  await expect.poll(async () => {
    const [game] = await storedRows<{ currentTrackId?: string }>(page, 'localGames')
    return game?.currentTrackId
  }).toBeTruthy()
}

/** Waits until a contest carries these game settings, for the same reason. */
export async function waitForStoredContestSettings(page: Page, name: string, settings: Record<string, unknown>) {
  await expect.poll(async () => {
    const contests = await storedRows<{ name: string, settings: unknown }>(page, 'contests')
    return contests.find(contest => contest.name === name)?.settings
  }).toMatchObject(settings)
}
