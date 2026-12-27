export type { CategoryCoverage, CoverageReport, CoverageReportDimension } from './categoryCoverage'
export { buildCoverageReport } from './categoryCoverage'
export { startCategoryGame } from './categoryGame'
export { blockedCombinationKeys, recordOnceUsage } from './categoryLimits'
export type { CombinationChoice } from './categoryPool'
export {
  choiceFromCategoryIds,
  combinationKey,
  combinationPoints,
  getCountsGiven,
  hasCandidates,
  isCategoryPoolExhausted,
  isFullyBlind,
  pickFromCategories,
  playableCombinations,
  SKIP,
  skipToken,
} from './categoryPool'
export type { FieldBag } from './categoryPredicate'
export { matchesCategory } from './categoryPredicate'
export { describeFrozenTrack, findFrozenTracks } from './frozenTrackSearch'
export { prepareGamePool } from './gamePool'
export type {
  Category,
  CategoryDimension,
  CategoryLimit,
  CategoryMatch,
  CategoryPoolState,
  Condition,
  FieldLimitation,
  FieldMinDistance,
  MultiValueMode,
  OtherValueException,
  OtherValueLimit,
} from './schemas'
export {
  categoryDimensionSchema,
  categoryLimitSchema,
  categoryPoolStateSchema,
  categorySchema,
  conditionSchema,
  fieldLimitationSchema,
  fieldMinDistanceSchema,
  trackPoolStateSchema,
} from './schemas'
export { createPool, isExhausted, pickRandom } from './trackPool'
