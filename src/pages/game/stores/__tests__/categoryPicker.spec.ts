import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db'
import { SKIP } from '@/engine'
import { setSession } from '@/services/navidrome'
import { decade, genre, SESSION, startGame } from './gameFixtures'

describe('categoryPicker store', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.localGames.clear()
    setSession(SESSION)
  })

  it('offers a Random tile only in an optional dimension, counted from the start', async () => {
    const { picker } = await startGame([
      decade(),
      genre(),
    ])
    const [decadeTiles, genreTiles] = picker.pickerDimensions

    expect(decadeTiles.optional).toBe(false)
    expect(decadeTiles.random).toBeUndefined()
    expect(genreTiles.optional).toBe(true)
    expect(genreTiles.random).toEqual({
      count: 5,
      unfilteredCount: 5,
      initialCount: 5,
      skipMultiplier: 1.5,
      points: undefined,
      selected: false,
      disabledReason: null,
    })
  })

  it('ignores Random in a mandatory dimension', async () => {
    const { picker } = await startGame([
      decade(),
      genre(),
    ])

    // With the genre picked, a Random decade would complete a playable choice — it must not take.
    picker.selectInDimension('genre', 'drama')
    picker.selectInDimension('decade', SKIP)
    expect(picker.selectionBlockReason).toBe('incomplete')

    // An earlier pick in the dimension stands.
    picker.selectInDimension('decade', '80s')
    picker.selectInDimension('decade', SKIP)
    expect(picker.pickerDimensions[0].categories.find(tile => tile.id === '80s')!.selected).toBe(true)
    expect(picker.selectionBlockReason).toBeNull()
  })

  it('uses up 80s · ? under once, but not 80s · drama', async () => {
    const { gameFlow, currentGame, picker } = await startGame([
      decade(),
      genre(),
    ], 'once')
    const teamId = currentGame.game!.currentTeamId!

    picker.selectInDimension('decade', '80s')
    picker.selectInDimension('genre', SKIP)
    await gameFlow.pickCombination()
    expect(currentGame.game!.categoryLimitUsedByTeams?.[teamId]).toEqual(['*genre+80s'])

    await gameFlow.startRound()
    picker.selectInDimension('decade', '80s')
    const genreTiles = picker.pickerDimensions[1]
    expect(genreTiles.random!.disabledReason).toBe('limit')
    expect(genreTiles.categories.find(tile => tile.id === 'drama')!.disabledReason).toBeNull()
  })
})
