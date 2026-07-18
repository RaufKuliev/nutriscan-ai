import {
  barcodeLookupResponseSchema,
  createFavoriteFoodResponseSchema,
  favoriteFoodInputSchema,
  listFavoriteFoodsResponseSchema,
  searchFoodsResponseSchema,
  type BarcodeLookupResponse,
  type CreateFavoriteFoodResponse,
  type FavoriteFoodInput,
  type ListFavoriteFoodsResponse,
  type SearchFoodsResponse,
} from '@nutriscan-ai/contracts'
import type { AuthenticatedTransport } from '@/platform/api'

export class FoodsApi {
  private readonly transport: AuthenticatedTransport

  constructor(transport: AuthenticatedTransport) {
    this.transport = transport
  }

  search(query: string): Promise<SearchFoodsResponse> {
    return this.transport.request(
      `/api/foods/search?query=${encodeURIComponent(query)}`,
      searchFoodsResponseSchema,
    )
  }

  listFavorites(): Promise<ListFavoriteFoodsResponse> {
    return this.transport.request('/api/foods/favorites', listFavoriteFoodsResponseSchema)
  }

  createFavorite(input: FavoriteFoodInput): Promise<CreateFavoriteFoodResponse> {
    const payload = favoriteFoodInputSchema.parse(input)
    return this.transport.request('/api/foods/favorites', createFavoriteFoodResponseSchema, {
      method: 'POST',
      body: payload,
    })
  }

  lookupBarcode(barcode: string): Promise<BarcodeLookupResponse> {
    return this.transport.request(
      `/api/foods/barcode/${encodeURIComponent(barcode)}`,
      barcodeLookupResponseSchema,
    )
  }
}
