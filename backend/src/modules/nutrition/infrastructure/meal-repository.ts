import type { FoodItem } from '@nutriscan-ai/contracts'

import type { DbClient } from '../../../db'
import type { CreateMealEntryInput, MealEntryRecord, MealFoodItemRecord, MealRepository } from '../application/ports'

export function createPrismaMealRepository(db: DbClient): MealRepository {
  return {
    async createMealEntry(input: CreateMealEntryInput): Promise<MealEntryRecord> {
      const record = await db.mealEntry.create({
        data: {
          userId: input.userId,
          source: input.source,
          photoObjectKey: input.photoObjectKey ?? null,
          loggedAt: input.loggedAt,
          foodItems: {
            create: input.items.map((item) => ({
              name: item.name,
              weightGrams: item.weightGrams,
              calories: item.calories,
              proteinGrams: item.proteinGrams,
              fatGrams: item.fatGrams,
              carbGrams: item.carbGrams,
              aiSuggestion: item.aiSuggestion ?? undefined,
            })),
          },
        },
        include: { foodItems: true },
      })

      return toMealEntryRecord(record)
    },

    async listMealEntries(input: { userId: string; from: Date; to: Date }): Promise<MealEntryRecord[]> {
      const records = await db.mealEntry.findMany({
        where: {
          userId: input.userId,
          loggedAt: { gte: input.from, lte: input.to },
        },
        include: { foodItems: true },
        orderBy: { loggedAt: 'asc' },
      })

      return records.map(toMealEntryRecord)
    },

    async listLoggedAtTimestamps(userId: string): Promise<Date[]> {
      const records = await db.mealEntry.findMany({
        where: { userId },
        select: { loggedAt: true },
      })
      return records.map((record) => record.loggedAt)
    },
  }
}

type PrismaMealEntryWithItems = {
  id: string
  source: MealEntryRecord['source']
  photoObjectKey: string | null
  loggedAt: Date
  createdAt: Date
  foodItems: Array<{
    id: string
    name: string
    weightGrams: number
    calories: number
    proteinGrams: number
    fatGrams: number
    carbGrams: number
    aiSuggestion: unknown
  }>
}

function toMealEntryRecord(record: PrismaMealEntryWithItems): MealEntryRecord {
  return {
    id: record.id,
    source: record.source,
    photoObjectKey: record.photoObjectKey,
    loggedAt: record.loggedAt,
    createdAt: record.createdAt,
    items: record.foodItems.map((item): MealFoodItemRecord => ({
      id: item.id,
      name: item.name,
      weightGrams: item.weightGrams,
      calories: item.calories,
      proteinGrams: item.proteinGrams,
      fatGrams: item.fatGrams,
      carbGrams: item.carbGrams,
      aiSuggestion: (item.aiSuggestion as FoodItem | null) ?? null,
    })),
  }
}
