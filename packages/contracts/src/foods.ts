import { z } from 'zod'

export const foodSearchSourceSchema = z.enum(['OPEN_FOOD_FACTS', 'USDA'])

export const foodSearchResultSchema = z.object({
  source: foodSearchSourceSchema,
  externalId: z.string(),
  name: z.string(),
  weightGrams: z.number().positive(),
  calories: z.number().nonnegative(),
  proteinGrams: z.number().nonnegative(),
  fatGrams: z.number().nonnegative(),
  carbGrams: z.number().nonnegative(),
})

export const searchFoodsResponseSchema = z.object({
  results: z.array(foodSearchResultSchema),
})

export const barcodeLookupResponseSchema = z.object({
  result: foodSearchResultSchema.nullable(),
})

export const favoriteFoodInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  weightGrams: z.number().positive().max(5000),
  calories: z.number().nonnegative().max(5000),
  proteinGrams: z.number().nonnegative().max(500),
  fatGrams: z.number().nonnegative().max(500),
  carbGrams: z.number().nonnegative().max(500),
})

export const favoriteFoodDtoSchema = favoriteFoodInputSchema.extend({
  id: z.string(),
})

export const listFavoriteFoodsResponseSchema = z.object({
  favorites: z.array(favoriteFoodDtoSchema),
})

export const createFavoriteFoodResponseSchema = z.object({
  favorite: favoriteFoodDtoSchema,
})

export type FoodSearchSource = z.infer<typeof foodSearchSourceSchema>
export type FoodSearchResult = z.infer<typeof foodSearchResultSchema>
export type SearchFoodsResponse = z.infer<typeof searchFoodsResponseSchema>
export type BarcodeLookupResponse = z.infer<typeof barcodeLookupResponseSchema>
export type FavoriteFoodInput = z.infer<typeof favoriteFoodInputSchema>
export type FavoriteFoodDto = z.infer<typeof favoriteFoodDtoSchema>
export type ListFavoriteFoodsResponse = z.infer<typeof listFavoriteFoodsResponseSchema>
export type CreateFavoriteFoodResponse = z.infer<typeof createFavoriteFoodResponseSchema>
