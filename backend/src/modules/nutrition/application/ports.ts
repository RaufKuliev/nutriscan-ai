import type { FoodItem, MealEntrySource } from '@nutriscan-ai/contracts'

export type VisionProvider = {
  recognizeFood(input: { imageBytes: Uint8Array; contentType: string }): Promise<FoodItem[]>
}

export type MealFoodItemRecord = FoodItem & {
  id: string
  aiSuggestion: FoodItem | null
}

export type MealEntryRecord = {
  id: string
  source: MealEntrySource
  photoObjectKey: string | null
  loggedAt: Date
  createdAt: Date
  items: MealFoodItemRecord[]
}

export type CreateMealEntryInput = {
  userId: string
  source: MealEntrySource
  photoObjectKey?: string
  loggedAt: Date
  items: Array<FoodItem & { aiSuggestion?: FoodItem }>
}

export type MealRepository = {
  createMealEntry(input: CreateMealEntryInput): Promise<MealEntryRecord>
  listMealEntries(input: { userId: string; from: Date; to: Date }): Promise<MealEntryRecord[]>
  listLoggedAtTimestamps(userId: string): Promise<Date[]>
}

export type Clock = {
  now(): Date
}

export type ExportWriter = {
  toXlsx(entries: MealEntryRecord[]): Promise<Uint8Array<ArrayBuffer>>
  toCsv(entries: MealEntryRecord[]): Uint8Array<ArrayBuffer>
}
