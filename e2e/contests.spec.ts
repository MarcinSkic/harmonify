import type { Locator, Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { category, importContest, openHome, openSetup, pickContest, startGame, storedGameSettings, waitForStoredContestSettings } from './localGame'

function dimension(page: Page, name: string): Locator {
  return page.getByTestId(/^dimension-/).filter({
    has: page.getByRole('heading', { name, exact: true }),
  })
}

function tile(scope: Page | Locator, name: string): Locator {
  return scope.locator('[data-category-id]', { hasText: name })
}

async function expectCategories(page: Page, name: string, categories: string[]) {
  await expect(dimension(page, name).locator('[data-category-id]')).toHaveText(categories.map(category => new RegExp(category)))
}

async function createContest(page: Page, name: string) {
  await page.getByRole('button', { name: 'New contest' }).click()
  await page.getByRole('dialog').getByLabel('Name').fill(name)
  await page.getByRole('dialog').getByRole('button', { name: 'Create' }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
}

async function addCategory(page: Page, dimensionName: string, name: string, field: string, value: string) {
  await dimension(page, dimensionName).getByRole('button', { name: 'Add category' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add category' })
  await dialog.getByLabel('Display name').fill(name)
  await dialog.getByPlaceholder('Field').fill(field)
  await dialog.getByPlaceholder('Value').fill(value)
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(dialog).toBeHidden()
}

/** Drags with real mouse moves, holding over the target long enough to check where it would land. */
async function drag(page: Page, from: Locator, to: Locator, side: 'left' | 'right') {
  const start = (await from.boundingBox())!
  const end = (await to.boundingBox())!
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
  await page.mouse.down()
  const x = end.x + end.width * (side === 'left'
    ? 0.2
    : 0.8)
  await page.mouse.move(x, end.y + end.height / 2, { steps: 8 })
  await page.mouse.move(x + 1, end.y + end.height / 2)
}

test('builds a contest from nothing and keeps a category dragged to another dimension', async ({ page }) => {
  await page.goto('/contests')
  await createContest(page, 'From scratch')
  await expect(page).toHaveURL(/\/contests\/[\w-]{36}$/)
  await expect(page.getByRole('heading', { name: 'From scratch' })).toBeVisible()

  await page.getByRole('button', { name: 'Add dimension' }).click()
  await dimension(page, 'Dimension 2').getByRole('button', { name: 'Rename dimension' }).click()
  await page.getByLabel('Dimension name').fill('Genre')
  await page.getByLabel('Dimension name').press('Enter')

  await addCategory(page, 'Categories', 'Easy', 'difficulty', 'easy')
  await addCategory(page, 'Categories', 'Medium', 'difficulty', 'medium')
  await addCategory(page, 'Categories', 'Hard', 'difficulty', 'hard')

  const marker = page.getByTestId('drop-marker')

  // Forward within a dimension, where the place left behind shifts the ones after it.
  await drag(page, tile(page, 'Easy'), tile(page, 'Medium'), 'right')
  await expect(tile(page, 'Medium').getByTestId('drop-marker')).toBeVisible()
  await page.mouse.up()
  await expectCategories(page, 'Categories', ['Medium', 'Easy', 'Hard'])
  await expect(marker).toBeHidden()

  // In place: no marker and no change.
  await drag(page, tile(page, 'Easy'), tile(page, 'Hard'), 'left')
  await expect(marker).toBeHidden()
  await page.mouse.up()
  await expectCategories(page, 'Categories', ['Medium', 'Easy', 'Hard'])

  // Into an empty dimension, then in front of the category already there.
  await drag(page, tile(page, 'Hard'), dimension(page, 'Genre').getByRole('button', { name: 'Add category' }), 'left')
  await page.mouse.up()
  await expectCategories(page, 'Genre', ['Hard'])
  await drag(page, tile(page, 'Medium'), tile(page, 'Hard'), 'left')
  await page.mouse.up()
  await expectCategories(page, 'Genre', ['Medium', 'Hard'])

  // The drag must not have opened the editor of anything it touched.
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.reload()
  await expectCategories(page, 'Categories', ['Easy'])
  await expectCategories(page, 'Genre', ['Medium', 'Hard'])
})

test('moves a category from the edit dialog and from its menu, then deletes the contest', async ({ page }) => {
  await page.goto('/contests')
  await createContest(page, 'Menus')
  await page.getByRole('button', { name: 'Add dimension' }).click()
  await addCategory(page, 'Categories', 'Easy', 'difficulty', 'easy')

  await page.getByRole('button', { name: /^Easy / }).click()
  await page.getByRole('combobox', { name: 'Dimension' }).click()
  await page.getByRole('option', { name: 'Dimension 2' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expectCategories(page, 'Dimension 2', ['Easy'])
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('button', { name: /^Easy / })).toBeFocused()

  await page.getByRole('button', { name: 'Actions for Easy' }).click()
  await page.getByRole('menuitem', { name: 'Move to Categories' }).click()
  await expectCategories(page, 'Categories', ['Easy'])

  await page.getByRole('button', { name: 'Duplicate contest' }).click()
  await expect(page.getByRole('heading', { name: 'Menus (copy)' })).toBeVisible()
  await page.getByRole('button', { name: 'Delete contest' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page).toHaveURL(/\/contests$/)

  // A dialog opened from a menu, twice: neither may leave the page behind it unclickable.
  await page.getByRole('button', { name: 'Actions for Menus' }).click()
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  await page.getByRole('dialog').getByLabel('Name').fill('Renamed')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Renamed' })).toBeVisible()
  await page.getByRole('button', { name: 'Actions for Renamed' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByText('No contests yet.')).toBeVisible()
  await page.getByRole('button', { name: 'New contest' }).click()
  await expect(page.getByRole('dialog', { name: 'New contest' })).toBeVisible()
})

test('saves the game settings of a contest as they are changed', async ({ page }) => {
  await page.goto('/contests')
  await createContest(page, 'With settings')
  const settings = page.locator('section', {
    has: page.getByRole('heading', { name: 'Game settings' }),
  })
  const duration = settings.getByLabel('Track duration', { exact: true })

  await settings.getByRole('button', { name: 'No round limit' }).click()
  await settings.getByLabel('Rounds', { exact: true }).fill('25')
  await settings.getByLabel('Rounds', { exact: true }).press('Tab')
  const increase = settings.getByRole('button', { name: 'Increase track duration' })
  for (let i = 0; i < 6; i++)
    await increase.click()
  await expect(duration).toHaveValue('26')
  await settings.getByRole('button', { name: 'No streak' }).click()
  await settings.getByRole('switch', { name: 'Show track categories' }).click()

  const from = settings.getByRole('slider', { name: 'Minimum' })
  const thumb = (await from.boundingBox())!
  const track = (await settings.getByRole('group', { name: 'Random start range' }).boundingBox())!
  await page.mouse.move(thumb.x + thumb.width / 2, thumb.y + thumb.height / 2)
  await page.mouse.down()
  // The slider takes the first move as the place it was grabbed at, so that one has to be small.
  await page.mouse.move(thumb.x + thumb.width / 2 + 1, thumb.y + thumb.height / 2)
  await page.mouse.move(track.x + track.width / 2, thumb.y + thumb.height / 2, { steps: 5 })
  await page.mouse.up()
  await expect(from).toHaveAttribute('aria-valuenow', '50')

  // Cleared, a field goes back to the number it had.
  await duration.fill('')
  await duration.press('Enter')
  await expect(duration).toHaveValue('26')
  await expect(duration).toBeFocused()
  await duration.fill('')
  await duration.press('Tab')
  await expect(duration).toHaveValue('26')
  await waitForStoredContestSettings(page, 'With settings', {
    trackDuration: 26,
    randomStartRange: [50, 90],
  })

  await page.reload()
  await expect(settings.getByLabel('Rounds', { exact: true })).toHaveValue('25')
  await expect(duration).toHaveValue('26')
  await expect(settings.getByRole('button', { name: 'No streak' })).toHaveAttribute('aria-pressed', 'true')
  await expect(settings.getByRole('switch', { name: 'Show track categories' })).not.toBeChecked()
  await expect(from).toHaveAttribute('aria-valuenow', '50')

  await settings.getByRole('button', { name: 'From start' }).click()
  await expect(from).toBeHidden()
})

test('fills the setup in from the contest and remembers what the player changed', async ({ page }) => {
  const album = {
    id: 'album-1',
    name: 'E2E Album',
    songs: [
      {
        id: 'song-1',
        title: 'Hard Song',
        artist: 'Artist 1',
        tags: {
          difficulty: ['hard'],
        },
      },
    ],
  }
  const dimensions = [
    {
      name: 'Difficulty',
      categories: [
        category('Hard', 'difficulty', 'hard', 1),
      ],
    },
  ]
  const unhandledRequests = await openHome(page, [album])
  await page.goto('/contests')
  await importContest(page, {
    name: 'Long',
    dimensions,
    settings: { trackDuration: 25 },
  })
  await page.reload()
  await importContest(page, { name: 'Short', dimensions })
  await page.getByRole('link', { name: 'Short' }).click()
  const duration = page.getByLabel('Track duration', { exact: true })
  const partialPoints = page.getByLabel('Partial points (bonus)', { exact: true })
  const status = page.getByRole('status').filter({ hasText: /setting/i })
  await partialPoints.press('ArrowUp')
  await duration.press('ArrowDown')
  await expect(duration).toHaveValue('19')
  await waitForStoredContestSettings(page, 'Short', { trackDuration: 19, partialPoints: 3 })

  await page.goto('/')
  await openSetup(page, album)
  await expect(duration).toHaveValue('20')
  await pickContest(page, 'Short')
  await expect(status).toHaveText('Settings from this contest')
  await expect(duration).toHaveValue('19')
  await expect(partialPoints).toHaveValue('3')
  await duration.press('ArrowDown')
  await expect(status).toHaveText('1 setting changed')
  await expect(duration).toHaveAccessibleDescription('Changed from the contest')
  await expect(partialPoints).toHaveAccessibleDescription('')

  await page.goBack()
  await page.goForward()
  await pickContest(page, 'Short')
  await expect(duration).toHaveValue('18')
  await page.reload()
  await pickContest(page, 'Short')
  await expect(duration).toHaveValue('18')

  await pickContest(page, 'Long')
  await expect(duration).toHaveValue('25')
  await expect(status).toHaveText('Settings from this contest')
  await page.getByRole('button', { name: 'Random', exact: true }).first().click()
  await expect(duration).toHaveValue('20')
  await pickContest(page, 'Short')
  await expect(duration).toHaveValue('18')

  await page.getByRole('button', { name: 'Reset to contest defaults' }).click()
  await expect(duration).toHaveValue('19')
  await expect(status).toHaveText('Settings from this contest')
  await expect(status).toBeFocused()

  await page.getByRole('button', { name: 'No round limit' }).click()
  await page.goto('/')
  await openSetup(page, album)
  await pickContest(page, 'Short')
  await startGame(page)
  expect(await storedGameSettings(page)).toMatchObject({
    gameMode: 'category',
    maxRounds: 10,
    trackDuration: 19,
    partialPoints: 3,
    randomStartRange: [10, 90],
  })
  expect(unhandledRequests).toEqual([])
})

test('copies categories from another contest and plays the contest built with them', async ({ page }) => {
  const album = {
    id: 'album-1',
    name: 'E2E Album',
    songs: [
      {
        id: 'song-1',
        title: 'Hard Drama Song',
        artist: 'Artist 1',
        tags: {
          difficulty: ['hard'],
          genre: ['drama'],
        },
      },
    ],
  }
  const unhandledRequests = await openHome(page, [album])
  await page.getByRole('link', { name: 'Contests' }).click()
  await importContest(page, {
    name: 'Source',
    dimensions: [
      {
        name: 'Difficulty',
        categories: [
          category('Easy', 'difficulty', 'easy', 0.5),
          category('Hard', 'difficulty', 'hard', 2),
        ],
      },
      {
        name: 'Genre',
        categories: [
          category('Drama', 'genre', 'drama', 1.5),
        ],
      },
    ],
  })

  await createContest(page, 'Built')
  await page.getByRole('button', { name: 'Add dimension' }).click()
  await addCategory(page, 'Categories', 'Easy', 'difficulty', 'easy')

  await dimension(page, 'Categories').getByRole('button', { name: 'Copy from contest' }).click()
  const dialog = page.getByRole('dialog', { name: 'Copy to Categories' })
  await expect(dialog.getByRole('checkbox', { name: /Easy.*Already in this contest/ })).toBeDisabled()
  await dialog.getByRole('group', { name: 'Difficulty' }).getByRole('button', { name: 'Select all' }).click()
  await dialog.getByRole('button', { name: 'Copy 1 category' }).click()
  await expect(dialog).toBeHidden()
  await expectCategories(page, 'Categories', ['Easy', 'Hard'])

  await dimension(page, 'Dimension 2').getByRole('button', { name: 'Copy from contest' }).click()
  // On the name rather than the box: the whole row is there to be clicked.
  await page.getByRole('dialog').getByText('Drama').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Copy 1 category' }).click()
  await expectCategories(page, 'Dimension 2', ['Drama'])

  await page.getByRole('link', { name: 'Back to contests' }).click()
  await page.getByRole('link', { name: 'Back to home' }).click()
  await openSetup(page, album)
  await pickContest(page, 'Built')
  await startGame(page)

  await page.getByRole('button', { name: /Hard/ }).click()
  await page.getByRole('button', { name: /Drama/ }).click()
  // 10 base points × 2 × 1.5, the multipliers copied with the categories.
  await expect(page.getByTestId('play-combination')).toHaveText(/Play\s*30/)
  await page.getByTestId('play-combination').click()
  await expect(page.getByText('Hard · Drama')).toBeVisible()
  expect(unhandledRequests).toEqual([])
})

test('drops at the end when "Add category" stands in a row of its own', async ({ page }) => {
  await page.goto('/contests')
  await importContest(page, {
    name: 'Full row',
    dimensions: [
      {
        name: 'Decade',
        categories: [
          '1970s',
          '1980s',
          '1990s',
          '2000s',
          '2010s',
        ].map(name => category(name, 'decade', name, 1)),
      },
      {
        name: 'Genre',
        categories: [
          category('Drama', 'genre', 'drama', 1),
        ],
      },
    ],
  })
  await page.getByRole('link', { name: 'Full row' }).click()

  const add = dimension(page, 'Decade').getByRole('button', { name: 'Add category' })
  const [lastTile, addTile] = [await tile(page, '2010s').boundingBox(), await add.boundingBox()]
  expect(addTile!.y).toBeGreaterThan(lastTile!.y)

  await drag(page, tile(page, 'Drama'), add, 'left')
  await expect(tile(page, '2010s').getByTestId('drop-marker')).toBeVisible()
  await page.mouse.up()
  await expectCategories(page, 'Decade', [
    '1970s',
    '1980s',
    '1990s',
    '2000s',
    '2010s',
    'Drama',
  ])
})

test('keeps the focus where the keyboard left it after an action from a menu', async ({ page }) => {
  await page.goto('/contests')
  await importContest(page, {
    name: 'B contest',
    dimensions: [
      {
        name: 'Difficulty',
        categories: [
          category('Easy', 'difficulty', 'easy', 1),
          category('Hard', 'difficulty', 'hard', 1),
        ],
      },
      { name: 'Genre', categories: [] },
    ],
  })
  await createContest(page, 'C contest')
  await page.getByRole('link', { name: 'Back to contests' }).click()
  const actions = (name: string) => page.getByRole('button', { name: `Actions for ${name}`, exact: true })

  /** Opens a menu and chooses an item with the keyboard alone. */
  async function choose(name: string, item: string) {
    await actions(name).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitem').first()).toBeFocused()
    while (!await page.getByRole('menuitem', { name: item }).evaluate(element => element === document.activeElement))
      await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
  }

  await choose('B contest', 'Delete')
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(actions('B contest')).toBeFocused()

  await choose('B contest', 'Rename')
  await expect(page.getByRole('dialog').getByLabel('Name')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(actions('B contest')).toBeFocused()

  // Behind the other contest, so its card changes place.
  await choose('B contest', 'Rename')
  await page.getByRole('dialog').getByLabel('Name').fill('D contest')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('article').last()).toContainText('D contest')
  await expect(actions('D contest')).toBeFocused()

  await page.getByRole('link', { name: 'D contest' }).press('Enter')
  await choose('Easy', 'Delete')
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(actions('Easy')).toBeFocused()

  await choose('Easy', 'Move to Genre')
  await expectCategories(page, 'Genre', ['Easy'])
  await expect(actions('Easy')).toBeFocused()
  await choose('Easy', 'Move to Difficulty')
  await expectCategories(page, 'Difficulty', ['Hard', 'Easy'])
  await expect(actions('Easy')).toBeFocused()

  await choose('Hard', 'Delete')
  await page.getByRole('button', { name: 'Delete', exact: true }).press('Enter')
  await expectCategories(page, 'Difficulty', ['Easy'])
  await expect(actions('Easy')).toBeFocused()
  await choose('Easy', 'Delete')
  await page.getByRole('button', { name: 'Delete', exact: true }).press('Enter')
  await expectCategories(page, 'Difficulty', [])
  await expect(dimension(page, 'Difficulty').getByRole('button', { name: 'Add category' })).toBeFocused()

  const copy = dimension(page, 'Genre').getByRole('button', { name: 'Copy from contest' })
  await copy.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Copy to Genre' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(copy).toBeFocused()
})
