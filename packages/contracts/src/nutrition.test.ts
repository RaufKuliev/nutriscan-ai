import { describe, expect, test } from 'bun:test'

import {
  createMealEntryResponseSchema,
  foodItemSchema,
  listMealEntriesResponseSchema,
  mealEntryCreateRequestSchema,
  mealFoodItemInputSchema,
  photoUploadIntentRequestSchema,
  photoUploadIntentResponseSchema,
  recognizeMealPhotoRequestSchema,
  recognizeMealPhotoResponseSchema,
  streakResponseSchema,
} from './index'

const validFoodItem = {
  name: 'Grilled chicken breast',
  weightGrams: 150,
  calories: 248,
  proteinGrams: 46.5,
  fatGrams: 5.4,
  carbGrams: 0,
}

describe('nutrition contracts', () => {
  test('validates a recognized food item shape', () => {
    expect(foodItemSchema.parse(validFoodItem)).toEqual(validFoodItem)

    expect(() => foodItemSchema.parse({ ...validFoodItem, weightGrams: 0 })).toThrow()
    expect(() => foodItemSchema.parse({ ...validFoodItem, calories: -1 })).toThrow()
    expect(() => foodItemSchema.parse({ ...validFoodItem, name: '' })).toThrow()
    expect(() => foodItemSchema.parse({ ...validFoodItem, weightGrams: 6000 })).toThrow()
  })

  test('validates photo upload intent request/response', () => {
    const request = { filename: 'lunch.jpg', contentType: 'image/jpeg' as const, byteSize: 2_000_000 }
    expect(photoUploadIntentRequestSchema.parse(request)).toEqual(request)

    expect(() =>
      photoUploadIntentRequestSchema.parse({ ...request, contentType: 'application/pdf' }),
    ).toThrow()
    expect(() => photoUploadIntentRequestSchema.parse({ ...request, byteSize: -1 })).toThrow()

    const response = {
      key: 'meal-photos/user1/2026/07/18/abc-lunch.jpg',
      uploadUrl: 'https://storage.example.com/upload',
      method: 'PUT' as const,
      headers: { 'Content-Type': 'image/jpeg' },
      contentLength: 2_000_000,
      expiresAt: '2026-07-18T12:00:00.000Z',
    }
    expect(photoUploadIntentResponseSchema.parse(response)).toEqual(response)
  })

  test('validates recognition request/response, including the empty-result no-food-detected case', () => {
    expect(recognizeMealPhotoRequestSchema.parse({ photoObjectKey: 'key' })).toEqual({
      photoObjectKey: 'key',
    })
    expect(() => recognizeMealPhotoRequestSchema.parse({ photoObjectKey: '' })).toThrow()

    expect(recognizeMealPhotoResponseSchema.parse({ items: [validFoodItem] })).toEqual({
      items: [validFoodItem],
    })
    // E1: no food detected is represented as an empty items array, not an error.
    expect(recognizeMealPhotoResponseSchema.parse({ items: [] })).toEqual({ items: [] })
  })

  test('accepts an edited food item that differs from its original AI suggestion', () => {
    const aiSuggestion = { ...validFoodItem, weightGrams: 120 }
    const edited = mealFoodItemInputSchema.parse({ ...validFoodItem, aiSuggestion })

    expect(edited.weightGrams).toBe(150)
    expect(edited.aiSuggestion).toEqual(aiSuggestion)
  })

  test('validates meal entry create request and response DTOs', () => {
    const createRequest = {
      source: 'PHOTO' as const,
      photoObjectKey: 'meal-photos/user1/2026/07/18/abc-lunch.jpg',
      loggedAt: '2026-07-18T12:00:00.000Z',
      items: [validFoodItem],
    }
    expect(mealEntryCreateRequestSchema.parse(createRequest)).toEqual(createRequest)
    expect(() => mealEntryCreateRequestSchema.parse({ ...createRequest, items: [] })).toThrow()
    expect(() =>
      mealEntryCreateRequestSchema.parse({ ...createRequest, source: 'UNKNOWN' }),
    ).toThrow()

    const entryDto = {
      id: 'meal_1',
      source: 'PHOTO' as const,
      photoObjectKey: createRequest.photoObjectKey,
      loggedAt: createRequest.loggedAt,
      createdAt: '2026-07-18T12:00:05.000Z',
      items: [{ id: 'item_1', ...validFoodItem, aiSuggestion: null }],
    }
    expect(createMealEntryResponseSchema.parse({ entry: entryDto })).toEqual({ entry: entryDto })
    expect(listMealEntriesResponseSchema.parse({ entries: [entryDto] })).toEqual({
      entries: [entryDto],
    })
  })

  test('validates the streak response', () => {
    expect(streakResponseSchema.parse({ streak: 5 })).toEqual({ streak: 5 })
    expect(() => streakResponseSchema.parse({ streak: -1 })).toThrow()
  })
})
