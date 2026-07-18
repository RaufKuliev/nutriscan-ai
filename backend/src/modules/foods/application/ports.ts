import type { FoodSearchResult } from '@nutriscan-ai/contracts'

export type FoodSearchProvider = {
  searchByName(query: string): Promise<FoodSearchResult[]>
}

export type BarcodeLookupProvider = {
  lookupByBarcode(barcode: string): Promise<FoodSearchResult | null>
}

export type FavoriteFoodRecord = {
  id: string
  name: string
  weightGrams: number
  calories: number
  proteinGrams: number
  fatGrams: number
  carbGrams: number
}

export type CreateFavoriteFoodInput = {
  userId: string
  name: string
  weightGrams: number
  calories: number
  proteinGrams: number
  fatGrams: number
  carbGrams: number
}

export type FavoriteFoodRepository = {
  listFavorites(userId: string): Promise<FavoriteFoodRecord[]>
  createFavorite(input: CreateFavoriteFoodInput): Promise<FavoriteFoodRecord>
}
