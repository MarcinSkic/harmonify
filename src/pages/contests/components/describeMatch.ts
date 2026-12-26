import type { ConditionRow } from './categoryMatchRows'
import type { CategoryMatch } from '@/db/schemas'
import { OPERATOR_LABELS, toRow } from './categoryMatchRows'

function describeRow({ field, operator, value, rangeEnd }: ConditionRow): string {
  switch (operator) {
    case 'gt':
      return `${field} > ${value}`
    case 'lt':
      return `${field} < ${value}`
    case 'inTheRange':
      return `${field} ${value}–${rangeEnd}`
    case 'isMissing':
    case 'isPresent':
      return `${field} ${OPERATOR_LABELS[operator]}`
    default:
      return `${field} ${OPERATOR_LABELS[operator]} ${value}`
  }
}

/** The conditions of a category in one line, e.g. `workYear 1990–1999 and grouping is OP`. */
export function describeMatch(match: CategoryMatch): string {
  return 'all' in match
    ? match.all.map(toRow).map(describeRow).join(' and ')
    : match.any.map(toRow).map(describeRow).join(' or ')
}
