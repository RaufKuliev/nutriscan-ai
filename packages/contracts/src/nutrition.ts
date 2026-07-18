import { z } from 'zod'

export const mealEntrySourceSchema = z.enum(['PHOTO', 'MANUAL', 'BARCODE', 'FAVORITE'])

export const foodItemSchema = z.object({
  name: z.string().trim().min(1).max(200),
  weightGrams: z.number().positive().max(5000),
  calories: z.number().nonnegative().max(5000),
  proteinGrams: z.number().nonnegative().max(500),
  fatGrams: z.number().nonnegative().max(500),
  carbGrams: z.number().nonnegative().max(500),
})

export const photoUploadIntentRequestSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  byteSize: z.number().int().positive().max(10 * 1024 * 1024),
})

export const photoUploadIntentResponseSchema = z.object({
  key: z.string(),
  uploadUrl: z.string(),
  method: z.literal('PUT'),
  headers: z.record(z.string(), z.string()),
  contentLength: z.number().int().positive(),
  expiresAt: z.string().datetime(),
})

export const recognizeMealPhotoRequestSchema = z.object({
  photoObjectKey: z.string().min(1),
})

export const recognizeMealPhotoResponseSchema = z.object({
  items: z.array(foodItemSchema),
})

export const mealFoodItemInputSchema = foodItemSchema.extend({
  aiSuggestion: foodItemSchema.optional(),
})

export const mealEntryCreateRequestSchema = z.object({
  source: mealEntrySourceSchema,
  photoObjectKey: z.string().min(1).optional(),
  loggedAt: z.string().datetime(),
  items: z.array(mealFoodItemInputSchema).min(1).max(50),
})

export const mealFoodItemDtoSchema = foodItemSchema.extend({
  id: z.string(),
  aiSuggestion: foodItemSchema.nullable(),
})

export const mealEntryDtoSchema = z.object({
  id: z.string(),
  source: mealEntrySourceSchema,
  photoObjectKey: z.string().nullable(),
  loggedAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  items: z.array(mealFoodItemDtoSchema),
})

export const listMealEntriesResponseSchema = z.object({
  entries: z.array(mealEntryDtoSchema),
})

export const createMealEntryResponseSchema = z.object({
  entry: mealEntryDtoSchema,
})

export const streakResponseSchema = z.object({
  streak: z.number().int().nonnegative(),
})

export const exportFormatSchema = z.enum(['xlsx', 'csv'])

export const exportMealEntriesRequestSchema = z.object({
  from: z.string().datetime(),
  to: z.string().datetime(),
  format: exportFormatSchema,
})

export type ExportFormat = z.infer<typeof exportFormatSchema>
export type ExportMealEntriesRequest = z.infer<typeof exportMealEntriesRequestSchema>

export type MealEntrySource = z.infer<typeof mealEntrySourceSchema>
export type FoodItem = z.infer<typeof foodItemSchema>
export type PhotoUploadIntentRequest = z.infer<typeof photoUploadIntentRequestSchema>
export type PhotoUploadIntentResponse = z.infer<typeof photoUploadIntentResponseSchema>
export type RecognizeMealPhotoRequest = z.infer<typeof recognizeMealPhotoRequestSchema>
export type RecognizeMealPhotoResponse = z.infer<typeof recognizeMealPhotoResponseSchema>
export type MealFoodItemInput = z.infer<typeof mealFoodItemInputSchema>
export type MealEntryCreateRequest = z.infer<typeof mealEntryCreateRequestSchema>
export type MealFoodItemDto = z.infer<typeof mealFoodItemDtoSchema>
export type MealEntryDto = z.infer<typeof mealEntryDtoSchema>
export type ListMealEntriesResponse = z.infer<typeof listMealEntriesResponseSchema>
export type CreateMealEntryResponse = z.infer<typeof createMealEntryResponseSchema>
export type StreakResponse = z.infer<typeof streakResponseSchema>
