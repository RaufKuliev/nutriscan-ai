import type { DbClient } from '../../../db'
import type { CreateFavoriteFoodInput, FavoriteFoodRecord, FavoriteFoodRepository } from '../application/ports'

export function createPrismaFavoriteFoodRepository(db: DbClient): FavoriteFoodRepository {
  return {
    async listFavorites(userId: string): Promise<FavoriteFoodRecord[]> {
      const records = await db.favoriteFood.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      })
      return records.map(toRecord)
    },

    async createFavorite(input: CreateFavoriteFoodInput): Promise<FavoriteFoodRecord> {
      const record = await db.favoriteFood.create({
        data: {
          userId: input.userId,
          name: input.name,
          weightGrams: input.weightGrams,
          calories: input.calories,
          proteinGrams: input.proteinGrams,
          fatGrams: input.fatGrams,
          carbGrams: input.carbGrams,
        },
      })
      return toRecord(record)
    },
  }
}

type PrismaFavoriteFood = {
  id: string
  name: string
  weightGrams: number
  calories: number
  proteinGrams: number
  fatGrams: number
  carbGrams: number
}

function toRecord(record: PrismaFavoriteFood): FavoriteFoodRecord {
  return {
    id: record.id,
    name: record.name,
    weightGrams: record.weightGrams,
    calories: record.calories,
    proteinGrams: record.proteinGrams,
    fatGrams: record.fatGrams,
    carbGrams: record.carbGrams,
  }
}
