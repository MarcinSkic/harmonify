import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db'
import { setSession } from '@/services/navidrome'
import { SESSION, startTeamGame, useGameStores } from './gameFixtures'

/** Red's turn in the first round of a random game. */
async function startThreeTeams() {
  const stores = await startTeamGame({ gameMode: 'random' }, ['Red', 'Blue', 'Green'])
  const [red, blue, green] = stores.currentGame.game!.teams
  return { ...stores, red, blue, green }
}

/** The game as the database holds it. */
async function savedGame() {
  return (await db.localGames.get(useGameStores().currentGame.game!.id))!
}

describe('teams store', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.localGames.clear()
    setSession(SESSION)
  })

  it('sorts the teams by score, leaving their order in the game alone', async () => {
    const { gameFlow, teams, currentGame, red, blue, green } = await startThreeTeams()
    await gameFlow.submitScores(new Map([
      [blue.id, 5],
      [green.id, 10],
    ]))

    expect(teams.sortedTeams.map(team => team.id)).toEqual([green.id, blue.id, red.id])
    expect(currentGame.game!.teams.map(team => team.id)).toEqual([red.id, blue.id, green.id])
  })

  it('passes the turn on when the team whose turn it is gets disabled', async () => {
    const { teams, red, blue } = await startThreeTeams()
    expect(teams.currentTeam?.id).toBe(red.id)

    await teams.toggleTeamDisabled(red.id)

    expect(teams.currentTeam?.id).toBe(blue.id)
    const saved = await savedGame()
    expect(saved.currentTeamId).toBe(blue.id)
    expect(saved.teams.map(team => team.disabled)).toEqual([true, false, false])
  })

  it('leaves the turn alone when another team is disabled or a team comes back', async () => {
    const { teams, red, blue } = await startThreeTeams()

    await teams.toggleTeamDisabled(blue.id)
    expect(teams.currentTeam?.id).toBe(red.id)

    await teams.toggleTeamDisabled(blue.id)
    expect(teams.currentTeam?.id).toBe(red.id)
    expect((await savedGame()).teams.map(team => team.disabled)).toEqual([false, false, false])
  })

  it('has no team to give the turn to once all are disabled', async () => {
    const { teams, red, blue, green } = await startThreeTeams()

    for (const team of [red, blue, green])
      await teams.toggleTeamDisabled(team.id)

    expect(teams.currentTeam).toBeUndefined()
    expect((await savedGame()).currentTeamId).toBeUndefined()
  })

  it('skips disabled teams and goes round', async () => {
    const { teams, red, blue, green } = await startThreeTeams()
    await teams.toggleTeamDisabled(blue.id)

    expect(teams.getNextEnabledTeamId(red.id)).toBe(green.id)
    expect(teams.getNextEnabledTeamId(green.id)).toBe(red.id)
  })

  it('gives the turn to the chosen team, but not to a disabled or an unknown one', async () => {
    const { teams, blue, green } = await startThreeTeams()
    await teams.toggleTeamDisabled(blue.id)

    await teams.setCurrentTeam(green.id)
    expect(teams.currentTeam?.id).toBe(green.id)
    expect((await savedGame()).currentTeamId).toBe(green.id)

    await teams.setCurrentTeam(blue.id)
    await teams.setCurrentTeam('unknown')
    expect(teams.currentTeam?.id).toBe(green.id)
    expect((await savedGame()).currentTeamId).toBe(green.id)
  })

  it('saves the team that takes the round over', async () => {
    const { teams, blue } = await startThreeTeams()

    await teams.setTakeoverTeam(blue.id)

    expect((await savedGame()).takeoverTeamId).toBe(blue.id)
  })

  it('adds a team mid-game with zeros for the rounds played so far', async () => {
    const { gameFlow, teams, red } = await startThreeTeams()
    for (const points of [10, 5]) {
      await gameFlow.submitScores(new Map([
        [red.id, points],
      ]))
    }

    await teams.addTeam('  Yellow ')
    await teams.addTeam(' ')

    const saved = await savedGame()
    expect(saved.teams.slice(3)).toEqual([
      {
        id: expect.any(String),
        name: 'Yellow',
        score: 0,
        roundScores: [0, 0],
        disabled: false,
      },
      {
        id: expect.any(String),
        name: 'Team 5',
        score: 0,
        roundScores: [0, 0],
        disabled: false,
      },
    ])
  })
})
