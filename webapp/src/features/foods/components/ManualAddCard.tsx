import type { FoodSearchResult, MealEntrySource } from '@nutriscan-ai/contracts'
import { useEffect, useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Typography } from '@/components/ui/typography'
import type { NutritionApi } from '@/features/nutrition'
import { useCreateMealEntryMutation } from '@/features/nutrition'
import type { FoodsApi } from '../api'
import { useCreateFavoriteMutation, useFavoritesQuery, useFoodSearchQuery } from '../queries'

const searchDebounceMs = 350

type Draft = {
  name: string
  weightGrams: string
  calories: string
  proteinGrams: string
  fatGrams: string
  carbGrams: string
}

const emptyDraft: Draft = { name: '', weightGrams: '', calories: '', proteinGrams: '', fatGrams: '', carbGrams: '' }

function draftFromFood(food: FoodSearchResult): Draft {
  return {
    name: food.name,
    weightGrams: String(food.weightGrams),
    calories: String(food.calories),
    proteinGrams: String(food.proteinGrams),
    fatGrams: String(food.fatGrams),
    carbGrams: String(food.carbGrams),
  }
}

export function ManualAddCard({ foodsApi, nutritionApi }: { foodsApi: FoodsApi; nutritionApi: NutritionApi }) {
  const [inputValue, setInputValue] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedQuery(inputValue), searchDebounceMs)
    return () => clearTimeout(timeout)
  }, [inputValue])

  const searchQuery = useFoodSearchQuery({ api: foodsApi, query: debouncedQuery })
  const favoritesQuery = useFavoritesQuery({ api: foodsApi })
  const createFavoriteMutation = useCreateFavoriteMutation({ api: foodsApi })
  const createMealEntryMutation = useCreateMealEntryMutation({ api: nutritionApi })

  async function saveDraft(source: MealEntrySource, alsoFavorite: boolean) {
    setSaveError(null)
    const parsed = {
      name: draft.name.trim(),
      weightGrams: Number(draft.weightGrams),
      calories: Number(draft.calories),
      proteinGrams: Number(draft.proteinGrams),
      fatGrams: Number(draft.fatGrams),
      carbGrams: Number(draft.carbGrams),
    }

    if (!parsed.name || !Number.isFinite(parsed.weightGrams) || parsed.weightGrams <= 0) {
      setSaveError('Укажите название и вес продукта')
      return
    }

    try {
      await createMealEntryMutation.mutateAsync({
        source,
        loggedAt: new Date().toISOString(),
        items: [parsed],
      })
      if (alsoFavorite) {
        await createFavoriteMutation.mutateAsync(parsed)
      }
      setDraft(emptyDraft)
      setInputValue('')
    } catch (caughtError) {
      setSaveError(caughtError instanceof Error ? caughtError.message : 'Не удалось сохранить продукт')
    }
  }

  async function quickAddFavorite(favorite: {
    name: string
    weightGrams: number
    calories: number
    proteinGrams: number
    fatGrams: number
    carbGrams: number
  }) {
    setSaveError(null)
    try {
      await createMealEntryMutation.mutateAsync({
        source: 'FAVORITE',
        loggedAt: new Date().toISOString(),
        items: [favorite],
      })
    } catch (caughtError) {
      setSaveError(caughtError instanceof Error ? caughtError.message : 'Не удалось добавить продукт')
    }
  }

  return (
    <Card data-testid="manual-add-card">
      <CardHeader>
        <CardTitle>Добавить продукт вручную</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <Tabs defaultValue="search">
          <TabsList>
            <TabsTrigger value="search">Поиск</TabsTrigger>
            <TabsTrigger value="manual">Вручную</TabsTrigger>
            <TabsTrigger value="favorites">Избранное</TabsTrigger>
          </TabsList>

          <TabsContent value="search" className="grid gap-3">
            <Input
              aria-label="Поиск продукта"
              placeholder="Например, банан"
              value={inputValue}
              onChange={(event) => setInputValue(event.target.value)}
            />
            {searchQuery.isFetching && (
              <div className="flex items-center gap-2" role="status">
                <Spinner />
                <Typography variant="bodySm" tone="muted">
                  Ищем...
                </Typography>
              </div>
            )}
            {searchQuery.data && searchQuery.data.results.length === 0 && (
              <Typography variant="bodySm" tone="muted">
                Ничего не найдено. Добавьте продукт вручную во вкладке «Вручную».
              </Typography>
            )}
            {searchQuery.data && searchQuery.data.results.length > 0 && (
              <ul className="grid gap-1">
                {searchQuery.data.results.map((food) => (
                  <li key={`${food.source}-${food.externalId}`}>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full justify-start"
                      onClick={() => setDraft(draftFromFood(food))}
                    >
                      {food.name} — {Math.round(food.calories)} ккал / 100г
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>

          <TabsContent value="manual">
            <Typography variant="bodySm" tone="muted">
              Заполните поля ниже (или выберите продукт во вкладке «Поиск», чтобы предзаполнить их).
            </Typography>
          </TabsContent>

          <TabsContent value="favorites" className="grid gap-2">
            {favoritesQuery.data && favoritesQuery.data.favorites.length === 0 && (
              <Empty>
                <EmptyTitle>Избранных продуктов пока нет</EmptyTitle>
                <EmptyDescription>Сохраните продукт из поиска или ручного ввода.</EmptyDescription>
              </Empty>
            )}
            {favoritesQuery.data?.favorites.map((favorite) => (
              <div key={favorite.id} className="flex items-center justify-between gap-3 rounded-md border p-2">
                <Typography variant="bodySm">
                  {favorite.name} — {Math.round(favorite.calories)} ккал
                </Typography>
                <Button type="button" size="sm" onClick={() => void quickAddFavorite(favorite)}>
                  Добавить
                </Button>
              </div>
            ))}
          </TabsContent>
        </Tabs>

        <DraftForm
          draft={draft}
          onChange={setDraft}
          onSave={() => void saveDraft('MANUAL', false)}
          onSaveAndFavorite={() => void saveDraft('MANUAL', true)}
          error={saveError}
        />
      </CardContent>
    </Card>
  )
}

function DraftForm({
  draft,
  onChange,
  onSave,
  onSaveAndFavorite,
  error,
}: {
  draft: Draft
  onChange: (draft: Draft) => void
  onSave: () => void
  onSaveAndFavorite: () => void
  error: string | null
}) {
  const nameId = useId()
  const weightId = useId()
  const caloriesId = useId()
  const proteinId = useId()
  const fatId = useId()
  const carbId = useId()

  return (
    <FieldGroup className="gap-3 rounded-md border p-3">
      <Field>
        <FieldLabel htmlFor={nameId}>Название</FieldLabel>
        <Input
          id={nameId}
          value={draft.name}
          onChange={(event) => onChange({ ...draft, name: event.target.value })}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Field>
          <FieldLabel htmlFor={weightId}>Вес (г)</FieldLabel>
          <Input
            id={weightId}
            type="number"
            value={draft.weightGrams}
            onChange={(event) => onChange({ ...draft, weightGrams: event.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={caloriesId}>Калории</FieldLabel>
          <Input
            id={caloriesId}
            type="number"
            value={draft.calories}
            onChange={(event) => onChange({ ...draft, calories: event.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={proteinId}>Белки (г)</FieldLabel>
          <Input
            id={proteinId}
            type="number"
            value={draft.proteinGrams}
            onChange={(event) => onChange({ ...draft, proteinGrams: event.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={fatId}>Жиры (г)</FieldLabel>
          <Input
            id={fatId}
            type="number"
            value={draft.fatGrams}
            onChange={(event) => onChange({ ...draft, fatGrams: event.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={carbId}>Углеводы (г)</FieldLabel>
          <Input
            id={carbId}
            type="number"
            value={draft.carbGrams}
            onChange={(event) => onChange({ ...draft, carbGrams: event.target.value })}
          />
        </Field>
      </div>
      {error && (
        <Typography role="alert" tone="destructive" variant="bodySm">
          {error}
        </Typography>
      )}
      <div className="flex gap-2">
        <Button type="button" onClick={onSave}>
          Сохранить в дневник
        </Button>
        <Button type="button" variant="outline" onClick={onSaveAndFavorite}>
          Сохранить и в избранное
        </Button>
      </div>
    </FieldGroup>
  )
}
