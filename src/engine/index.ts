export type { CategoryCoverage, CoverageReport, CoverageReportDimension } from './categoryCoverage'
export { buildCoverageReport } from './categoryCoverage'
export type { CategoryGameState, PickBlockReason } from './categoryGame'
export {
  blockedKeysOfCurrentTeam,
  completeChoice,
  isLimitBlocked,
  pickBlockReason,
  playCombination,
  startCategoryGame,
} from './categoryGame'
export type { CombinationChoice } from './categoryPool'
export {
  choiceFromCategoryIds,
  combinationPoints,
  getCountsGiven,
  isCategoryPoolExhausted,
  markTrackPlayed,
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
  Condition,
  FieldLimitation,
  FieldMinDistance,
  LocalGuessLevel,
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
  localGuessLevelSchema,
  trackPoolStateSchema,
} from './schemas'
export { classifyScore, takeoverPoints } from './scoring'
export { createPool, isExhausted, pickRandom } from './trackPool'
