import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyTitle } from '@/components/ui/empty'
import { Spinner } from '@/components/ui/spinner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Typography } from '@/components/ui/typography'
import type { NutritionApi } from '../api'
import { dailyTotals, useTodayMealEntriesQuery } from '../queries'

export function DiaryList({ api }: { api: NutritionApi }) {
  const entriesQuery = useTodayMealEntriesQuery({ api })

  if (entriesQuery.isLoading) {
    return (
      <div className="flex items-center gap-3" role="status">
        <Spinner />
        <Typography variant="bodySm" tone="muted">
          Загрузка дневника...
        </Typography>
      </div>
    )
  }

  if (entriesQuery.isError) {
    return (
      <Typography role="alert" tone="destructive">
        Не удалось загрузить дневник питания.
      </Typography>
    )
  }

  const entries = entriesQuery.data?.entries ?? []
  const allItems = entries.flatMap((entry) => entry.items)
  const totals = dailyTotals(allItems)

  if (entries.length === 0) {
    return (
      <Empty>
        <EmptyTitle>Сегодня приёмов пищи ещё нет</EmptyTitle>
        <EmptyDescription>Сфотографируйте еду выше, чтобы начать вести дневник.</EmptyDescription>
      </Empty>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Дневник за сегодня</CardTitle>
        <Typography variant="bodySm" tone="muted">
          Итого: {Math.round(totals.calories)} ккал · Б {Math.round(totals.proteinGrams)} г · Ж{' '}
          {Math.round(totals.fatGrams)} г · У {Math.round(totals.carbGrams)} г
        </Typography>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Время</TableHead>
              <TableHead>Продукт</TableHead>
              <TableHead>Вес (г)</TableHead>
              <TableHead>Калории</TableHead>
              <TableHead>Б/Ж/У</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.flatMap((entry) =>
              entry.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    {new Date(entry.loggedAt).toLocaleTimeString('ru-RU', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </TableCell>
                  <TableCell>{item.name}</TableCell>
                  <TableCell>{item.weightGrams}</TableCell>
                  <TableCell>{Math.round(item.calories)}</TableCell>
                  <TableCell>
                    {Math.round(item.proteinGrams)}/{Math.round(item.fatGrams)}/
                    {Math.round(item.carbGrams)}
                  </TableCell>
                </TableRow>
              )),
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
