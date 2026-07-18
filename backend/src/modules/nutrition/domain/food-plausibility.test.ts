import { describe, expect, test } from 'bun:test'

import { isPlausibleFoodItem } from './food-plausibility'

describe('isPlausibleFoodItem', () => {
  test('accepts a food item whose calories roughly match its macros', () => {
    expect(
      isPlausibleFoodItem({
        name: 'Chicken breast',
        weightGrams: 150,
        calories: 248,
        proteinGrams: 46.5,
        fatGrams: 5.4,
        carbGrams: 0,
      }),
    ).toBe(true)
  })

  test('accepts a zero-calorie, zero-macro item (e.g. water, black coffee)', () => {
    expect(
      isPlausibleFoodItem({
        name: 'Water',
        weightGrams: 250,
        calories: 0,
        proteinGrams: 0,
        fatGrams: 0,
        carbGrams: 0,
      }),
    ).toBe(true)
  })

  test('rejects a food item whose calories wildly contradict its macros', () => {
    expect(
      isPlausibleFoodItem({
        name: 'Mismatched item',
        weightGrams: 100,
        calories: 900,
        proteinGrams: 5,
        fatGrams: 1,
        carbGrams: 5,
      }),
    ).toBe(false)
  })

  test('rejects out-of-range weight and calories', () => {
    expect(
      isPlausibleFoodItem({
        name: 'Too heavy',
        weightGrams: 6000,
        calories: 100,
        proteinGrams: 1,
        fatGrams: 1,
        carbGrams: 1,
      }),
    ).toBe(false)
    expect(
      isPlausibleFoodItem({
        name: 'Too caloric',
        weightGrams: 100,
        calories: 6000,
        proteinGrams: 1,
        fatGrams: 1,
        carbGrams: 1,
      }),
    ).toBe(false)
  })
})
