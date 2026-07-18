import type { FoodSearchResult } from '@nutriscan-ai/contracts'

import type { BarcodeLookupProvider, FoodSearchProvider } from '../application/ports'

const baseUrl = 'https://world.openfoodfacts.org'
// Open Food Facts asks integrators to identify themselves with a descriptive User-Agent.
const userAgent = 'nutriscan-ai/1.0 (+https://github.com/di-sukharev/vibe)'

type OffProduct = {
  code?: string
  product_name?: string
  quantity?: string
  nutriments?: Record<string, number>
}

function toFoodSearchResult(product: OffProduct): FoodSearchResult | null {
  const name = product.product_name?.trim()
  const nutriments = product.nutriments
  if (!name || !nutriments) return null

  const calories = nutriments['energy-kcal_100g']
  if (typeof calories !== 'number') return null

  return {
    source: 'OPEN_FOOD_FACTS',
    externalId: product.code ?? name,
    name,
    weightGrams: 100,
    calories,
    proteinGrams: nutriments['proteins_100g'] ?? 0,
    fatGrams: nutriments['fat_100g'] ?? 0,
    carbGrams: nutriments['carbohydrates_100g'] ?? 0,
  }
}

export function createOpenFoodFactsProvider(): FoodSearchProvider & BarcodeLookupProvider {
  return {
    async searchByName(query: string): Promise<FoodSearchResult[]> {
      const url = new URL(`${baseUrl}/cgi/search.pl`)
      url.searchParams.set('search_terms', query)
      url.searchParams.set('search_simple', '1')
      url.searchParams.set('action', 'process')
      url.searchParams.set('json', '1')
      url.searchParams.set('page_size', '10')
      url.searchParams.set('fields', 'code,product_name,quantity,nutriments')

      const response = await fetch(url, { headers: { 'User-Agent': userAgent } })
      if (!response.ok) {
        throw new Error(`Open Food Facts search failed with status ${response.status}`)
      }

      const payload = (await response.json()) as { products?: OffProduct[] }
      return (payload.products ?? [])
        .map(toFoodSearchResult)
        .filter((result): result is FoodSearchResult => result !== null)
    },

    async lookupByBarcode(barcode: string): Promise<FoodSearchResult | null> {
      const url = new URL(`${baseUrl}/api/v2/product/${encodeURIComponent(barcode)}.json`)
      url.searchParams.set('fields', 'code,product_name,quantity,nutriments')

      const response = await fetch(url, { headers: { 'User-Agent': userAgent } })
      if (!response.ok) {
        throw new Error(`Open Food Facts product lookup failed with status ${response.status}`)
      }

      const payload = (await response.json()) as { status?: number; product?: OffProduct }
      if (payload.status !== 1 || !payload.product) return null

      return toFoodSearchResult(payload.product)
    },
  }
}
