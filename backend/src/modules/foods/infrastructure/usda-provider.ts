import type { FoodSearchResult } from '@nutriscan-ai/contracts'

import type { FoodSearchProvider } from '../application/ports'

const baseUrl = 'https://api.nal.usda.gov/fdc/v1'

type UsdaFoodNutrient = {
  nutrientName?: string
  value?: number
}

type UsdaFood = {
  fdcId: number
  description?: string
  foodNutrients?: UsdaFoodNutrient[]
}

function nutrientValue(nutrients: UsdaFoodNutrient[] | undefined, name: string): number {
  return nutrients?.find((nutrient) => nutrient.nutrientName === name)?.value ?? 0
}

function toFoodSearchResult(food: UsdaFood): FoodSearchResult | null {
  const name = food.description?.trim()
  if (!name) return null

  return {
    source: 'USDA',
    externalId: String(food.fdcId),
    name,
    weightGrams: 100,
    calories: nutrientValue(food.foodNutrients, 'Energy'),
    proteinGrams: nutrientValue(food.foodNutrients, 'Protein'),
    fatGrams: nutrientValue(food.foodNutrients, 'Total lipid (fat)'),
    carbGrams: nutrientValue(food.foodNutrients, 'Carbohydrate, by difference'),
  }
}

export type UsdaProviderConfig = {
  apiKey: string
}

// USDA's public DEMO_KEY (rate-limited to 30/hr, 50/day per IP) works out of the box
// for local development without requiring the user to sign up for their own key;
// set USDA_API_KEY in backend/.env to use a real key in production.
export function createUsdaProvider(config: UsdaProviderConfig = { apiKey: 'DEMO_KEY' }): FoodSearchProvider {
  return {
    async searchByName(query: string): Promise<FoodSearchResult[]> {
      const url = new URL(`${baseUrl}/foods/search`)
      url.searchParams.set('api_key', config.apiKey)
      url.searchParams.set('query', query)
      url.searchParams.set('pageSize', '10')

      const response = await fetch(url)
      if (!response.ok) {
        throw new Error(`USDA FoodData Central search failed with status ${response.status}`)
      }

      const payload = (await response.json()) as { foods?: UsdaFood[] }
      return (payload.foods ?? [])
        .map(toFoodSearchResult)
        .filter((result): result is FoodSearchResult => result !== null)
    },
  }
}
