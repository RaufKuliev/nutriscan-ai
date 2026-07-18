import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { FoodItem, MealEntryCreateRequest } from '@nutriscan-ai/contracts'

import type { NutritionApi } from './api'

export const mealEntriesQueryKey = ['nutrition', 'meal-entries'] as const
export const streakQueryKey = ['nutrition', 'streak'] as const

export function todayRange() {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  return { from: start.toISOString(), to: end.toISOString() }
}

export function useTodayMealEntriesQuery({ api }: { api: NutritionApi }) {
  const range = todayRange()
  return useQuery({
    queryKey: [...mealEntriesQueryKey, range.from, range.to],
    queryFn: () => api.listMealEntries(range),
  })
}

// Week starts Monday, matching the ru-RU calendar convention.
export function weekRange() {
  const now = new Date()
  const dayOfWeek = now.getDay() === 0 ? 7 : now.getDay()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (dayOfWeek - 1))
  const end = new Date(start)
  end.setDate(end.getDate() + 7)
  return { from: start.toISOString(), to: end.toISOString() }
}

export function useWeekMealEntriesQuery({ api }: { api: NutritionApi }) {
  const range = weekRange()
  return useQuery({
    queryKey: [...mealEntriesQueryKey, 'week', range.from, range.to],
    queryFn: () => api.listMealEntries(range),
  })
}

export function useStreakQuery({ api }: { api: NutritionApi }) {
  return useQuery({
    queryKey: streakQueryKey,
    queryFn: () => api.getStreak(),
  })
}

export function useUploadMealPhotoMutation({ api }: { api: NutritionApi }) {
  return useMutation({
    mutationFn: async (file: File) => {
      const upload = await api.requestPhotoUploadUrl({
        filename: file.name,
        contentType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
        byteSize: file.size,
      })
      await api.uploadPhotoBytes(upload, file)
      return upload.key
    },
  })
}

export function useRecognizeMealPhotoMutation({ api }: { api: NutritionApi }) {
  return useMutation({
    mutationFn: (photoObjectKey: string) => api.recognizePhoto({ photoObjectKey }),
  })
}

export function useCreateMealEntryMutation({ api }: { api: NutritionApi }) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: MealEntryCreateRequest) => api.createMealEntry(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: mealEntriesQueryKey })
      void queryClient.invalidateQueries({ queryKey: streakQueryKey })
    },
  })
}

export function dailyTotals(items: FoodItem[]) {
  return items.reduce(
    (totals, item) => ({
      calories: totals.calories + item.calories,
      proteinGrams: totals.proteinGrams + item.proteinGrams,
      fatGrams: totals.fatGrams + item.fatGrams,
      carbGrams: totals.carbGrams + item.carbGrams,
    }),
    { calories: 0, proteinGrams: 0, fatGrams: 0, carbGrams: 0 },
  )
}
