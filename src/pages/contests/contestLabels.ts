import type { Contest } from '@/db/schemas'

export function countLabel(count: number, singular: string, plural: string = `${singular}s`): string {
  return `${count} ${count === 1
    ? singular
    : plural}`
}

export function categoryCountLabel(contest: Contest): string {
  const count = contest.dimensions.reduce((sum, d) => sum + d.categories.length, 0)
  return countLabel(count, 'category', 'categories')
}

/** The dimensions are left out while there is only one: the user has not split the contest yet. */
export function contestSummary(contest: Contest): string {
  const { length } = contest.dimensions
  return length > 1
    ? `${categoryCountLabel(contest)} · ${countLabel(length, 'dimension')}`
    : categoryCountLabel(contest)
}

/** What a contest plays by; rules it does not have are left out. */
export function contestRules({ basePoints, valueLimitations, minDistances }: Contest): string {
  const parts = [
    countLabel(basePoints, 'base point'),
  ]
  if (valueLimitations.length > 0)
    parts.push(countLabel(valueLimitations.length, 'limit'))
  if (minDistances.length > 0)
    parts.push(countLabel(minDistances.length, 'distance'))
  return parts.join(' · ')
}
