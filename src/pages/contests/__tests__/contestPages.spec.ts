import type { VueWrapper } from '@vue/test-utils'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { toast } from 'vue-sonner'
import { db } from '@/db'
import { ContestService } from '@/services'
import { eventually } from '../components/__tests__/eventually'
import ContestsView from '../ContestsView.vue'
import ContestView from '../ContestView.vue'

let wrapper: VueWrapper | null = null

/** Every text the page has shown, so that something shown for a moment only is caught too. */
let shown: string[]
let observer: MutationObserver

async function openPage(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/',
        name: 'home',
        component: {
          render: () => null,
        },
      },
      { path: '/contests', name: 'contests', component: ContestsView },
      {
        path: '/contests/:id',
        name: 'contest',
        component: ContestView,
        props: true,
      },
    ],
  })
  await router.push(path)
  wrapper = mount(RouterView, {
    attachTo: document.body,
    global: {
      plugins: [router],
    },
  })
  shown.push(document.body.textContent!)
  return router
}

function button(label: string): HTMLElement {
  const found = [
    ...document.querySelectorAll<HTMLElement>('button, [role="menuitem"]'),
  ].find(element => (element.getAttribute('aria-label') ?? element.textContent?.trim()) === label)
  if (!found)
    throw new Error(`No "${label}" button`)
  return found
}

async function click(label: string) {
  (await eventually(() => button(label))).click()
}

async function chooseFromMenu(contestName: string, label: string) {
  await click(`Actions for ${contestName}`)
  await click(label)
}

function heading(): string | undefined {
  return document.querySelector('h1')?.textContent?.trim()
}

beforeEach(async () => {
  setActivePinia(createPinia())
  vi.spyOn(toast, 'error')
  await db.contests.clear()
  shown = []
  observer = new MutationObserver(() => shown.push(document.body.textContent!))
  observer.observe(document.body, { childList: true, subtree: true, characterData: true })
})

afterEach(() => {
  observer.disconnect()
  vi.restoreAllMocks()
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('the page of a contest', () => {
  it('shows the contest without a moment of "not found"', async () => {
    const id = await ContestService.addContest('Konkurs')
    await openPage(`/contests/${id}`)

    await eventually(() => expect(heading()).toBe('Konkurs'))
    expect(shown.join()).not.toContain('Contest not found')
  })

  it('says a contest does not exist and leads back to the list', async () => {
    await openPage(`/contests/${crypto.randomUUID()}`)

    await eventually(() => expect(heading()).toBe('Contest not found'))
    expect(document.querySelector('main a')?.getAttribute('href')).toBe('/contests')
  })

  it('goes to the list once deleted, without a moment of "not found"', async () => {
    const id = await ContestService.addContest('Konkurs')
    const router = await openPage(`/contests/${id}`)

    await click('Delete contest')
    await click('Delete')

    await eventually(() => expect(router.currentRoute.value.name).toBe('contests'))
    await eventually(() => expect(document.body.textContent).toContain('No contests yet.'))
    expect(await db.contests.count()).toBe(0)
    expect(shown.join()).not.toContain('Contest not found')
  })

  it('stays when the contest could not be deleted', async () => {
    const id = await ContestService.addContest('Konkurs')
    const router = await openPage(`/contests/${id}`)
    vi.spyOn(db.contests, 'delete').mockRejectedValueOnce(new Error('Disk full'))

    await click('Delete contest')
    await click('Delete')

    await eventually(() => expect(toast.error).toHaveBeenCalledWith('Failed to delete contest: Disk full'))
    expect(router.currentRoute.value.params.id).toBe(id)
    expect(heading()).toBe('Konkurs')
  })

  it('makes one copy on a double click', async () => {
    const id = await ContestService.addContest('Konkurs')
    await openPage(`/contests/${id}`)

    const duplicate = await eventually(() => button('Duplicate contest'))
    duplicate.click()
    duplicate.click()

    await eventually(() => expect(heading()).toBe('Konkurs (copy)'))
    expect(await db.contests.count()).toBe(2)
  })

  it('opens the duplicate in its place', async () => {
    const id = await ContestService.addContest('Konkurs')
    const router = await openPage(`/contests/${id}`)

    await click('Duplicate contest')

    await eventually(() => expect(heading()).toBe('Konkurs (copy)'))
    expect(router.currentRoute.value.params.id).not.toBe(id)
    expect(shown.join()).not.toContain('Contest not found')
  })
})

describe('the list of contests', () => {
  it('does not call the list empty before it is read', async () => {
    await ContestService.addContest('Konkurs')
    await openPage('/contests')

    await eventually(() => expect(document.querySelector('article h2')?.textContent?.trim()).toBe('Konkurs'))
    expect(shown.join()).not.toContain('No contests yet.')
  })

  it('names the dimensions of a contest, or the first categories of its only one', async () => {
    const split = await ContestService.addContest('Split')
    await ContestService.addDimension(split, 'Genre')
    const flat = await ContestService.addContest('Flat')
    const [{ id: dimensionId }] = (await db.contests.get(flat))!.dimensions
    for (const displayName of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) {
      await ContestService.addCategory(flat, dimensionId, {
        displayName,
        multiplier: 1,
        match: {
          all: [
            {
              is: { grouping: displayName },
            },
          ],
        },
      })
    }
    await openPage('/contests')

    const cards = await eventually(() => {
      const links = [
        ...document.querySelectorAll('article a'),
      ]
      expect(links).toHaveLength(2)
      return links
    })
    expect(cards.map(card => card.getAttribute('href'))).toEqual([`/contests/${flat}`, `/contests/${split}`])
    expect(cards[0].textContent).toContain('A, B, C, D, E, F…')
    expect(cards[0].textContent).not.toContain('Categories')
    expect(cards[1].textContent).toMatch(/Categories.*Genre/s)
  })

  it('opens a new contest and a duplicate of an old one', async () => {
    await ContestService.addContest('Konkurs')
    const router = await openPage('/contests')

    await chooseFromMenu('Konkurs', 'Duplicate')
    await eventually(() => expect(heading()).toBe('Konkurs (copy)'))

    await router.push('/contests')
    await click('New contest')
    const input = await eventually(() => {
      const element = document.querySelector<HTMLInputElement>('#contest-name')
      expect(element).not.toBeNull()
      return element!
    })
    input.value = 'Finał'
    input.dispatchEvent(new Event('input'))
    await click('Create')
    await eventually(() => expect(heading()).toBe('Finał'))
    expect(shown.join()).not.toContain('Contest not found')
  })

  it('deletes a contest only once confirmed', async () => {
    await ContestService.addContest('Konkurs')
    await openPage('/contests')

    await chooseFromMenu('Konkurs', 'Delete')
    await eventually(() => expect(document.querySelector('[role="alertdialog"]')?.textContent)
      .toContain('This deletes the "Konkurs" contest for good, with its 0 categories.'))
    expect(await db.contests.count()).toBe(1)

    await click('Delete')
    await eventually(() => expect(document.body.textContent).toContain('No contests yet.'))
  })
})
