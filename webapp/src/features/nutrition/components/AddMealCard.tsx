import { useForm } from '@tanstack/react-form'
import type { FoodItem, MealFoodItemInput } from '@nutriscan-ai/contracts'
import { useId, useRef, useState } from 'react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Typography } from '@/components/ui/typography'
import { NutritionApi } from '../api'
import {
  useCreateMealEntryMutation,
  useRecognizeMealPhotoMutation,
  useUploadMealPhotoMutation,
} from '../queries'

type FlowState =
  | { step: 'idle' }
  | { step: 'uploading' }
  | { step: 'recognizing' }
  | { step: 'no-food-detected' }
  | { step: 'reviewing'; photoObjectKey: string; items: FoodItem[] }
  | { step: 'error'; message: string }

export function AddMealCard({ api }: { api: NutritionApi }) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [flow, setFlow] = useState<FlowState>({ step: 'idle' })
  const [recognitionMs, setRecognitionMs] = useState<number | null>(null)

  const uploadMutation = useUploadMealPhotoMutation({ api })
  const recognizeMutation = useRecognizeMealPhotoMutation({ api })
  const createMutation = useCreateMealEntryMutation({ api })

  async function handleFileSelected(file: File) {
    setFlow({ step: 'uploading' })
    setRecognitionMs(null)

    try {
      const photoObjectKey = await uploadMutation.mutateAsync(file)
      setFlow({ step: 'recognizing' })

      const startedAt = performance.now()
      const result = await recognizeMutation.mutateAsync(photoObjectKey)
      setRecognitionMs(Math.round(performance.now() - startedAt))

      if (result.items.length === 0) {
        setFlow({ step: 'no-food-detected' })
        return
      }

      setFlow({ step: 'reviewing', photoObjectKey, items: result.items })
    } catch (caughtError) {
      setFlow({
        step: 'error',
        message: caughtError instanceof Error ? caughtError.message : 'Не удалось распознать фото',
      })
    }
  }

  async function handleSave(photoObjectKey: string, aiItems: FoodItem[], items: MealFoodItemInput[]) {
    try {
      await createMutation.mutateAsync({
        source: 'PHOTO',
        photoObjectKey,
        loggedAt: new Date().toISOString(),
        items: items.map((item, index) => ({ ...item, aiSuggestion: aiItems[index] })),
      })
      setFlow({ step: 'idle' })
      if (fileInputRef.current) fileInputRef.current.value = ''
    } catch (caughtError) {
      setFlow({
        step: 'error',
        message: caughtError instanceof Error ? caughtError.message : 'Не удалось сохранить приём пищи',
      })
    }
  }

  return (
    <Card data-testid="add-meal-card">
      <CardHeader>
        <CardTitle>Добавить приём пищи</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          aria-label="Сфотографировать еду"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void handleFileSelected(file)
          }}
        />

        {flow.step === 'uploading' && <LoadingRow label="Загрузка фото..." />}
        {flow.step === 'recognizing' && <LoadingRow label="Распознавание еды (до 15 секунд)..." />}

        {flow.step === 'no-food-detected' && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Не удалось распознать еду на фото</AlertTitle>
            <AlertDescription>
              Попробуйте другое фото или добавьте блюдо вручную (скоро будет доступно).
            </AlertDescription>
          </Alert>
        )}

        {flow.step === 'error' && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Что-то пошло не так</AlertTitle>
            <AlertDescription>{flow.message}</AlertDescription>
          </Alert>
        )}

        {flow.step === 'reviewing' && (
          <MealReviewForm
            key={flow.photoObjectKey}
            aiItems={flow.items}
            recognitionMs={recognitionMs}
            onSave={(items) => handleSave(flow.photoObjectKey, flow.items, items)}
          />
        )}
      </CardContent>
    </Card>
  )
}

function MealReviewForm({
  aiItems,
  recognitionMs,
  onSave,
}: {
  aiItems: FoodItem[]
  recognitionMs: number | null
  onSave: (items: MealFoodItemInput[]) => Promise<void>
}) {
  const form = useForm({
    defaultValues: { items: aiItems as MealFoodItemInput[] },
    onSubmit: async ({ value }) => {
      await onSave(value.items)
    },
  })

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <FieldGroup className="gap-4">
        {recognitionMs !== null && (
          <Typography variant="bodySm" tone="muted">
            Распознано за {(recognitionMs / 1000).toFixed(1)} сек
          </Typography>
        )}

        {aiItems.map((_item, index) => (
          <div key={index} className="grid gap-3 rounded-md border p-3">
            <form.Field name={`items[${index}].name`}>
              {(field) => (
                <TextRow
                  label="Название"
                  value={field.state.value as string}
                  onChange={(value) => field.handleChange(value)}
                />
              )}
            </form.Field>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <form.Field name={`items[${index}].weightGrams`}>
                {(field) => (
                  <NumberRow
                    label="Вес (г)"
                    value={field.state.value as number}
                    onChange={(value) => field.handleChange(value)}
                  />
                )}
              </form.Field>
              <form.Field name={`items[${index}].calories`}>
                {(field) => (
                  <NumberRow
                    label="Калории"
                    value={field.state.value as number}
                    onChange={(value) => field.handleChange(value)}
                  />
                )}
              </form.Field>
              <form.Field name={`items[${index}].proteinGrams`}>
                {(field) => (
                  <NumberRow
                    label="Белки (г)"
                    value={field.state.value as number}
                    onChange={(value) => field.handleChange(value)}
                  />
                )}
              </form.Field>
              <form.Field name={`items[${index}].fatGrams`}>
                {(field) => (
                  <NumberRow
                    label="Жиры (г)"
                    value={field.state.value as number}
                    onChange={(value) => field.handleChange(value)}
                  />
                )}
              </form.Field>
              <form.Field name={`items[${index}].carbGrams`}>
                {(field) => (
                  <NumberRow
                    label="Углеводы (г)"
                    value={field.state.value as number}
                    onChange={(value) => field.handleChange(value)}
                  />
                )}
              </form.Field>
            </div>
          </div>
        ))}

        <form.Subscribe
          selector={(state) => state.isSubmitting}
          children={(isSubmitting) => (
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Сохранение...' : 'Сохранить'}
            </Button>
          )}
        />
      </FieldGroup>
    </form>
  )
}

function TextRow({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} value={value} onChange={(event) => onChange(event.target.value)} />
    </Field>
  )
}

function NumberRow({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (value: number) => void
}) {
  const id = useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </Field>
  )
}

function LoadingRow({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3" role="status">
      <Spinner />
      <Typography variant="bodySm" tone="muted">
        {label}
      </Typography>
    </div>
  )
}
