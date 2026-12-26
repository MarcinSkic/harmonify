import type { Locator, Page } from '@playwright/test'
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/contests')
})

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
  await page.getByRole('button', { name: 'New contest' }).click()
  await page.getByRole('dialog').getByLabel('Name').fill('From scratch')
  await page.getByRole('dialog').getByRole('button', { name: 'Create' }).click()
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
  await page.getByRole('button', { name: 'New contest' }).click()
  await page.getByRole('dialog').getByLabel('Name').fill('Menus')
  await page.getByRole('dialog').getByRole('button', { name: 'Create' }).click()
  await page.getByRole('button', { name: 'Add dimension' }).click()
  await addCategory(page, 'Categories', 'Easy', 'difficulty', 'easy')

  await page.getByRole('button', { name: /^Easy / }).click()
  await page.getByRole('combobox', { name: 'Dimension' }).click()
  await page.getByRole('option', { name: 'Dimension 2' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expectCategories(page, 'Dimension 2', ['Easy'])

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
