import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Typography } from '@/components/ui/typography'
import type { NutritionApi } from '../api'
import { dailyTotals, useStreakQuery, useTodayMealEntriesQuery, useWeekMealEntriesQuery } from '../queries'

export function Dashboard({ api, dailyNorm }: { api: NutritionApi; dailyNorm: number | null }) {
  const todayQuery = useTodayMealEntriesQuery({ api })
  const weekQuery = useWeekMealEntriesQuery({ api })
  const streakQuery = useStreakQuery({ api })
  const streak = streakQuery.data?.streak ?? 0

  if (dailyNorm === null) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Прогресс</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2">
          <Typography tone="muted">Заполните профиль, чтобы увидеть дневную норму.</Typography>
          <Typography variant="bodySm" tone="muted" data-testid="streak">
            Стрик: {streak} {streakDayWord(streak)}
          </Typography>
        </CardContent>
      </Card>
    )
  }

  const todayCalories = dailyTotals(todayQuery.data?.entries.flatMap((entry) => entry.items) ?? []).calories
  const weekCalories = dailyTotals(weekQuery.data?.entries.flatMap((entry) => entry.items) ?? []).calories
  const weekNorm = dailyNorm * 7

  const dayPercent = Math.min(100, Math.round((todayCalories / dailyNorm) * 100))
  const weekPercent = Math.min(100, Math.round((weekCalories / weekNorm) * 100))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Прогресс</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <Typography variant="bodySm" tone="muted" data-testid="streak">
          Стрик: {streak} {streakDayWord(streak)}
        </Typography>
        <div className="grid gap-1">
          <Typography variant="bodySm" tone="muted">
            За день: {Math.round(todayCalories)} / {dailyNorm} ккал
          </Typography>
          <Progress value={dayPercent} aria-label="Прогресс за день" />
        </div>
        <div className="grid gap-1">
          <Typography variant="bodySm" tone="muted">
            За неделю: {Math.round(weekCalories)} / {weekNorm} ккал
          </Typography>
          <Progress value={weekPercent} aria-label="Прогресс за неделю" />
        </div>
      </CardContent>
    </Card>
  )
}

function streakDayWord(streak: number) {
  const lastTwoDigits = streak % 100
  const lastDigit = streak % 10

  if (lastTwoDigits >= 11 && lastTwoDigits <= 14) return 'дней'
  if (lastDigit === 1) return 'день'
  if (lastDigit >= 2 && lastDigit <= 4) return 'дня'
  return 'дней'
}
