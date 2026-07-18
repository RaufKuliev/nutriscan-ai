import type { FoodItem } from '@nutriscan-ai/contracts'

// 4 kcal/g protein, 4 kcal/g carb, 9 kcal/g fat is the standard Atwater approximation.
// AI-recognized macros rarely match calories exactly, so this only guards against
// wildly inconsistent output (e.g. a model returning macros for a different item),
// not against normal rounding drift.
const atwaterToleranceRatio = 0.4

export function isPlausibleFoodItem(item: FoodItem): boolean {
  if (item.weightGrams <= 0 || item.weightGrams > 5000) return false
  if (item.calories < 0 || item.calories > 5000) return false
  if (item.proteinGrams < 0 || item.fatGrams < 0 || item.carbGrams < 0) return false

  const estimatedCalories = item.proteinGrams * 4 + item.carbGrams * 4 + item.fatGrams * 9

  if (estimatedCalories === 0) {
    return item.calories === 0
  }

  const deviation = Math.abs(item.calories - estimatedCalories) / estimatedCalories
  return deviation <= atwaterToleranceRatio
}
