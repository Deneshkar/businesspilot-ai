export {
  default as BusinessRecommendation,
  RECOMMENDATION_TYPES,
  RECOMMENDATION_PRIORITIES,
  RECOMMENDATION_STATUSES,
  type BusinessRecommendationDocument,
  type RecommendationType,
  type RecommendationPriority,
  type RecommendationStatus,
} from '../../../models/BusinessRecommendation'

export const PRIORITY_RANK: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
}
