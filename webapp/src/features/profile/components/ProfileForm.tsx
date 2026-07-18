import { useForm } from '@tanstack/react-form'
import type { ProfileActivityLevel, ProfileGender, ProfileGoal, ProfileUpsertRequest } from '@nutriscan-ai/contracts'
import { useId } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Spinner } from '@/components/ui/spinner'
import { Typography } from '@/components/ui/typography'
import type { ProfileApi } from '../api'
import { useProfileQuery, useUpsertProfileMutation } from '../queries'

const activityLevelLabels: Record<ProfileActivityLevel, string> = {
  SEDENTARY: 'Сидячий образ жизни',
  LIGHT: 'Лёгкая активность (1-3 раза в неделю)',
  MODERATE: 'Умеренная активность (3-5 раз в неделю)',
  ACTIVE: 'Высокая активность (6-7 раз в неделю)',
  VERY_ACTIVE: 'Очень высокая активность',
}

const goalLabels: Record<ProfileGoal, string> = {
  LOSE: 'Похудение',
  MAINTAIN: 'Поддержание веса',
  GAIN: 'Набор массы',
}

type ProfileFormValues = {
  gender: ProfileGender
  birthDate: string
  heightCm: number
  weightKg: number
  activityLevel: ProfileActivityLevel
  goal: ProfileGoal
  manualNormOverride: string
}

export function ProfileForm({ api }: { api: ProfileApi }) {
  const profileQuery = useProfileQuery({ api })

  if (profileQuery.isLoading) {
    return (
      <div className="flex items-center gap-3" role="status">
        <Spinner />
      </div>
    )
  }

  const profile = profileQuery.data?.profile ?? null

  return (
    <ProfileFormInner
      key={profileQuery.dataUpdatedAt}
      api={api}
      defaultValues={{
        gender: profile?.gender ?? 'MALE',
        birthDate: profile?.birthDate ?? '',
        heightCm: profile?.heightCm ?? 170,
        weightKg: profile?.weightKg ?? 70,
        activityLevel: profile?.activityLevel ?? 'MODERATE',
        goal: profile?.goal ?? 'MAINTAIN',
        manualNormOverride: profile?.manualNormOverride ? String(profile.manualNormOverride) : '',
      }}
      computedNorm={profile?.computedNorm ?? null}
      effectiveNorm={profile?.effectiveNorm ?? null}
    />
  )
}

function ProfileFormInner({
  api,
  defaultValues,
  computedNorm,
  effectiveNorm,
}: {
  api: ProfileApi
  defaultValues: ProfileFormValues
  computedNorm: number | null
  effectiveNorm: number | null
}) {
  const upsertMutation = useUpsertProfileMutation({ api })
  const genderId = useId()
  const birthDateId = useId()
  const heightId = useId()
  const weightId = useId()
  const activityId = useId()
  const goalId = useId()
  const overrideId = useId()

  const form = useForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      const request: ProfileUpsertRequest = {
        gender: value.gender,
        birthDate: value.birthDate,
        heightCm: Number(value.heightCm),
        weightKg: Number(value.weightKg),
        activityLevel: value.activityLevel,
        goal: value.goal,
        manualNormOverride: value.manualNormOverride.trim() === '' ? null : Number(value.manualNormOverride),
      }
      await upsertMutation.mutateAsync(request)
    },
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Профиль и норма</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <FieldGroup className="gap-4">
            <div className="grid grid-cols-2 gap-3">
              <form.Field name="gender">
                {(field) => (
                  <Field>
                    <FieldLabel htmlFor={genderId}>Пол</FieldLabel>
                    <NativeSelect
                      id={genderId}
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.target.value as ProfileGender)}
                    >
                      <NativeSelectOption value="MALE">Мужской</NativeSelectOption>
                      <NativeSelectOption value="FEMALE">Женский</NativeSelectOption>
                    </NativeSelect>
                  </Field>
                )}
              </form.Field>

              <form.Field name="birthDate">
                {(field) => (
                  <Field>
                    <FieldLabel htmlFor={birthDateId}>Дата рождения</FieldLabel>
                    <Input
                      id={birthDateId}
                      type="date"
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                  </Field>
                )}
              </form.Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <form.Field name="heightCm">
                {(field) => (
                  <Field>
                    <FieldLabel htmlFor={heightId}>Рост (см)</FieldLabel>
                    <Input
                      id={heightId}
                      type="number"
                      inputMode="decimal"
                      value={field.state.value}
                      onChange={(event) => field.handleChange(Number(event.target.value))}
                    />
                  </Field>
                )}
              </form.Field>

              <form.Field name="weightKg">
                {(field) => (
                  <Field>
                    <FieldLabel htmlFor={weightId}>Вес (кг)</FieldLabel>
                    <Input
                      id={weightId}
                      type="number"
                      inputMode="decimal"
                      value={field.state.value}
                      onChange={(event) => field.handleChange(Number(event.target.value))}
                    />
                  </Field>
                )}
              </form.Field>
            </div>

            <form.Field name="activityLevel">
              {(field) => (
                <Field>
                  <FieldLabel htmlFor={activityId}>Уровень активности</FieldLabel>
                  <NativeSelect
                    id={activityId}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value as ProfileActivityLevel)}
                  >
                    {(Object.keys(activityLevelLabels) as ProfileActivityLevel[]).map((level) => (
                      <NativeSelectOption key={level} value={level}>
                        {activityLevelLabels[level]}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
              )}
            </form.Field>

            <form.Field name="goal">
              {(field) => (
                <Field>
                  <FieldLabel htmlFor={goalId}>Цель</FieldLabel>
                  <NativeSelect
                    id={goalId}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value as ProfileGoal)}
                  >
                    {(Object.keys(goalLabels) as ProfileGoal[]).map((goal) => (
                      <NativeSelectOption key={goal} value={goal}>
                        {goalLabels[goal]}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
              )}
            </form.Field>

            {computedNorm !== null && (
              <Typography variant="bodySm" tone="muted">
                Расчётная норма: {computedNorm} ккал/день
              </Typography>
            )}

            <form.Field name="manualNormOverride">
              {(field) => (
                <Field>
                  <FieldLabel htmlFor={overrideId}>
                    Ручная норма, ккал (необязательно, переопределяет расчётную)
                  </FieldLabel>
                  <Input
                    id={overrideId}
                    type="number"
                    inputMode="numeric"
                    placeholder="Например, 2200"
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                </Field>
              )}
            </form.Field>

            {effectiveNorm !== null && (
              <Typography variant="emphasis" data-testid="effective-norm">
                Действующая норма: {effectiveNorm} ккал/день
              </Typography>
            )}

            <form.Subscribe
              selector={(state) => state.isSubmitting}
              children={(isSubmitting) => (
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Сохранение...' : 'Сохранить профиль'}
                </Button>
              )}
            />
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}
