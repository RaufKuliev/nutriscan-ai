import { describe, expect, test } from 'bun:test'

import {
  barcodeLookupResponseSchema,
  createFavoriteFoodResponseSchema,
  favoriteFoodInputSchema,
  foodSearchResultSchema,
  listFavoriteFoodsResponseSchema,
  searchFoodsResponseSchema,
} from './index'

const validResult = {
  source: 'OPEN_FOOD_FACTS' as const,
  externalId: '3017620422003',
  name: 'Nutella',
  weightGrams: 100,
  calories: 539,
  proteinGrams: 6.3,
  fatGrams: 30.9,
  carbGrams: 57.5,
}

describe('foods contracts', () => {
  test('validates a food search result and search response', () => {
    expect(foodSearchResultSchema.parse(validResult)).toEqual(validResult)
    expect(() => foodSearchResultSchema.parse({ ...validResult, source: 'BAD' })).toThrow()
    expect(searchFoodsResponseSchema.parse({ results: [validResult] })).toEqual({
      results: [validResult],
    })
  })

  test('validates a barcode lookup response, including a not-found result', () => {
    expect(barcodeLookupResponseSchema.parse({ result: validResult })).toEqual({ result: validResult })
    expect(barcodeLookupResponseSchema.parse({ result: null })).toEqual({ result: null })
  })

  test('validates favorite food input and DTOs', () => {
    const input = {
      name: 'Nutella',
      weightGrams: 100,
      calories: 539,
      proteinGrams: 6.3,
      fatGrams: 30.9,
      carbGrams: 57.5,
    }
    expect(favoriteFoodInputSchema.parse(input)).toEqual(input)

    const dto = { id: 'fav_1', ...input }
    expect(createFavoriteFoodResponseSchema.parse({ favorite: dto })).toEqual({ favorite: dto })
    expect(listFavoriteFoodsResponseSchema.parse({ favorites: [dto] })).toEqual({ favorites: [dto] })
  })
})
