import type { FoodSearchResult } from '@nutriscan-ai/contracts'

import type {
  BarcodeLookupProvider,
  CreateFavoriteFoodInput,
  FavoriteFoodRecord,
  FavoriteFoodRepository,
  FoodSearchProvider,
} from './ports'

type FoodsServiceDeps = {
  favoritesRepository: FavoriteFoodRepository
  openFoodFacts: FoodSearchProvider & BarcodeLookupProvider
  usda: FoodSearchProvider
}

export class FoodsService {
  constructor(private readonly deps: FoodsServiceDeps) {}

  // Both providers are queried in parallel and independently tolerant of failure:
  // a slow/broken external API degrades to fewer (or zero) results, never an error,
  // so the caller always has a path to manual entry instead of a dead end.
  async search(query: string): Promise<FoodSearchResult[]> {
    const [offResult, usdaResult] = await Promise.allSettled([
      this.deps.openFoodFacts.searchByName(query),
      this.deps.usda.searchByName(query),
    ])

    const results: FoodSearchResult[] = []
    if (offResult.status === 'fulfilled') results.push(...offResult.value)
    if (usdaResult.status === 'fulfilled') results.push(...usdaResult.value)

    return results
  }

  async lookupBarcode(barcode: string): Promise<FoodSearchResult | null> {
    try {
      return await this.deps.openFoodFacts.lookupByBarcode(barcode)
    } catch {
      return null
    }
  }

  async listFavorites(userId: string): Promise<FavoriteFoodRecord[]> {
    return this.deps.favoritesRepository.listFavorites(userId)
  }

  async createFavorite(input: CreateFavoriteFoodInput): Promise<FavoriteFoodRecord> {
    return this.deps.favoritesRepository.createFavorite(input)
  }
}
