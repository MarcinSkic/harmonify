import { describe, expect, it } from 'vitest'
import { classifyScore, takeoverPoints } from '../../index'

type ScoreStake = Parameters<typeof classifyScore>[1]

describe('takeoverPoints', () => {
  it('is half of the round, an odd one rounded up', () => {
    expect(takeoverPoints(20)).toBe(10)
    expect(takeoverPoints(15)).toBe(8)
    expect(takeoverPoints(1)).toBe(1)
    expect(takeoverPoints(0)).toBe(0)
  })

  it('is any other percent of it when given, rounded too', () => {
    expect(takeoverPoints(20, 25)).toBe(5)
    expect(takeoverPoints(15, 25)).toBe(4)
    expect(takeoverPoints(10, 1)).toBe(0)
    expect(takeoverPoints(15, 100)).toBe(15)
  })
})

describe('classifyScore', () => {
  const random: ScoreStake = { mode: 'random', fullPoints: 10 }
  const ownRound: ScoreStake = { mode: 'category', fullPoints: 15, isCurrentTeam: true }
  const othersRound: ScoreStake = { mode: 'category', fullPoints: 15, isCurrentTeam: false }
  const forcedTrack: ScoreStake = { mode: 'category', isCurrentTeam: true }

  it.each([
    ['a random round', random],
    ['the own round', ownRound],
    ['the round of another team', othersRound],
    ['a forced track', forcedTrack],
    [
      'a round worth nothing',
      { mode: 'category', fullPoints: 0, isCurrentTeam: true },
    ],
  ] satisfies [string, ScoreStake][])('is none for no points in %s', (_, stake) => {
    expect(classifyScore(0, stake)).toBe('none')
  })

  it('is full from the worth of the round up, for any team', () => {
    for (const stake of [ownRound, othersRound]) {
      expect(classifyScore(15, stake)).toBe('full')
      expect(classifyScore(17, stake)).toBe('full')
    }
    expect(classifyScore(10, random)).toBe('full')
    expect(classifyScore(12, random)).toBe('full')
  })

  it('is a takeover from the rounded half up, for another team only', () => {
    expect(classifyScore(8, othersRound)).toBe('takeover')
    expect(classifyScore(14, othersRound)).toBe('takeover')
    expect(classifyScore(7, othersRound)).toBe('artist')
    expect(classifyScore(8, ownRound)).toBe('artist')
    expect(classifyScore(14, ownRound)).toBe('artist')
  })

  it('is a takeover from the given percent of the round', () => {
    const quarter: ScoreStake = { ...othersRound, takeoverPercent: 25 }
    expect(classifyScore(4, quarter)).toBe('takeover')
    expect(classifyScore(3, quarter)).toBe('artist')
    expect(classifyScore(4, { ...ownRound, takeoverPercent: 25 })).toBe('artist')
  })

  it('knows no takeover in a random round', () => {
    expect(classifyScore(9, random)).toBe('artist')
    expect(classifyScore(5, random)).toBe('artist')
  })

  it('is artist for any score of a forced track', () => {
    expect(classifyScore(1, forcedTrack)).toBe('artist')
    expect(classifyScore(100, { mode: 'category', isCurrentTeam: false })).toBe('artist')
  })

  it('is what the host said, whatever the points', () => {
    // Half of 10 with a bonus of 5 is as much as the whole round, the bonus alone as much as the half.
    const stake: ScoreStake = { mode: 'category', fullPoints: 10, isCurrentTeam: false }
    expect(classifyScore(10, stake, 'takeover')).toBe('takeover')
    expect(classifyScore(5, stake, 'artist')).toBe('artist')
    expect(classifyScore(10, random, 'artist')).toBe('artist')
    expect(classifyScore(3, ownRound, 'full')).toBe('full')
  })

  it('is none for no points, whatever the host said', () => {
    expect(classifyScore(0, ownRound, 'full')).toBe('none')
  })

  it('is artist for negative points', () => {
    for (const stake of [
      random,
      ownRound,
      othersRound,
      forcedTrack,
    ])
      expect(classifyScore(-3, stake)).toBe('artist')
  })
})
