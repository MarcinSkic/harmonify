import type { GameRepository } from '../../types'
import type { LocalGame } from '@/db/schemas'
import { beforeEach, describe, expect, it } from 'vitest'
import { defaultLocalGameSettings } from '@/lib/gameSettings'

function makeGame(id: string, createdAt: number, status: LocalGame['status'] = 'playing'): LocalGame {
  return {
    id,
    createdAt,
    status,
    teams: [
      {
        id: 'red',
        name: 'Red',
        score: 0,
        roundScores: [],
        disabled: false,
      },
    ],
    settings: {
      ...defaultLocalGameSettings(),
      saveGame: true,
    },
    currentRound: 0,
    trackPoolState: {
      availableTrackIds: ['song-1'],
      playedTrackIds: [],
    },
    currentSkippedDimensionIds: [],
    roundPhase: 'playing',
    rounds: [],
    navidromeTracks: {
      'song-1': {
        id: 'song-1',
        overlayKey: 'song-1',
        title: 'Track',
        playbackRange: null,
        fields: {
          decade: ['80s'],
        },
      },
    },
    navidromeSources: [],
    minDistances: [],
  }
}

/**
 * What every implementation of `GameRepository` has to do. Data goes in and out through the interface
 * alone, so that the same tests run against any storage.
 */
export function describeGameRepository(name: string, repository: GameRepository) {
  async function storedIds() {
    const ids: string[] = []
    await repository.each(game => ids.push(game.id))
    return ids.sort()
  }

  describe(`${name} as a GameRepository`, () => {
    beforeEach(async () => {
      for (const id of await storedIds())
        await repository.delete(id)
    })

    it('should give back a saved game whole', async () => {
      await repository.save(makeGame('a', 1))

      expect(await repository.get('a')).toEqual(makeGame('a', 1))
    })

    it('should give undefined for a game that is not there', async () => {
      expect(await repository.get('missing')).toBeUndefined()
    })

    it('should replace the whole game of the same id, dropping fields the new one lacks', async () => {
      await repository.save({
        ...makeGame('a', 1),
        currentTrackId: 'song-1',
        basePoints: 10,
      })
      const replacement = {
        ...makeGame('a', 1),
        currentRound: 2,
      }
      await repository.save(replacement)

      const stored = await repository.get('a')
      expect(stored).toEqual(replacement)
      expect(stored).not.toHaveProperty('currentTrackId')
      expect(stored).not.toHaveProperty('basePoints')
      expect(await storedIds()).toEqual(['a'])
    })

    it('should keep what was saved when the objects outside change', async () => {
      const game = makeGame('a', 1)
      await repository.save(game)

      game.teams[0].score = 50
      const read = await repository.get('a')
      read!.teams[0].score = 70

      expect(await repository.get('a')).toEqual(makeGame('a', 1))
    })

    it('should list only the games being played, the newest first', async () => {
      await repository.save(makeGame('b-middle', 2))
      await repository.save(makeGame('c-oldest', 1))
      await repository.save(makeGame('a-newest', 3))
      await repository.save(makeGame('finished', 4, 'finished'))
      await repository.save(makeGame('setup', 5, 'setup'))

      const unfinished = await repository.getUnfinished()

      expect(unfinished.map(game => game.id)).toEqual(['a-newest', 'b-middle', 'c-oldest'])
    })

    it('should stop listing a game once it is saved as finished', async () => {
      await repository.save(makeGame('a', 1))
      await repository.save(makeGame('a', 1, 'finished'))

      expect(await repository.getUnfinished()).toEqual([])
    })

    it('should delete only the game asked for, and not mind a missing one', async () => {
      await repository.save(makeGame('a', 1))
      await repository.save(makeGame('b', 2))

      await repository.delete('a')
      await repository.delete('missing')

      expect(await storedIds()).toEqual(['b'])
    })

    it('should visit every game once, whatever its status', async () => {
      await repository.save(makeGame('a', 1))
      await repository.save(makeGame('b', 2, 'finished'))
      const visited: LocalGame[] = []

      await repository.each(game => visited.push(game))

      expect(visited).toHaveLength(2)
      expect(visited).toEqual(expect.arrayContaining([
        makeGame('a', 1),
        makeGame('b', 2, 'finished'),
      ]))
    })
  })
}
