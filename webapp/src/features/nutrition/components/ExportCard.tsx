import type { ExportFormat } from '@nutriscan-ai/contracts'
import { useId, useState } from 'react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Spinner } from '@/components/ui/spinner'
import { Typography } from '@/components/ui/typography'
import type { NutritionApi } from '../api'

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10)
}

function thirtyDaysAgoIsoDate() {
  return new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

export function ExportCard({ api }: { api: NutritionApi }) {
  const fromId = useId()
  const toId = useId()
  const formatId = useId()

  const [from, setFrom] = useState(thirtyDaysAgoIsoDate())
  const [to, setTo] = useState(todayIsoDate())
  const [format, setFormat] = useState<ExportFormat>('xlsx')
  const [status, setStatus] = useState<'idle' | 'downloading' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  async function handleDownload() {
    setStatus('downloading')
    setErrorMessage(null)
    try {
      const { blob, filename } = await api.exportMealEntries({
        from: new Date(`${from}T00:00:00.000Z`).toISOString(),
        to: new Date(`${to}T23:59:59.999Z`).toISOString(),
        format,
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      setStatus('idle')
    } catch (caughtError) {
      setStatus('error')
      setErrorMessage(caughtError instanceof Error ? caughtError.message : 'Не удалось экспортировать данные')
    }
  }

  return (
    <Card data-testid="export-card">
      <CardHeader>
        <CardTitle>Экспорт статистики</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <FieldGroup className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field>
            <FieldLabel htmlFor={fromId}>С</FieldLabel>
            <Input id={fromId} type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor={toId}>По</FieldLabel>
            <Input id={toId} type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor={formatId}>Формат</FieldLabel>
            <NativeSelect
              id={formatId}
              value={format}
              onChange={(event) => setFormat(event.target.value as ExportFormat)}
            >
              <NativeSelectOption value="xlsx">.xlsx</NativeSelectOption>
              <NativeSelectOption value="csv">.csv</NativeSelectOption>
            </NativeSelect>
          </Field>
        </FieldGroup>

        {status === 'error' && errorMessage && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Не удалось экспортировать</AlertTitle>
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        )}

        <Button type="button" onClick={() => void handleDownload()} disabled={status === 'downloading'} className="w-fit">
          {status === 'downloading' ? (
            <span className="flex items-center gap-2">
              <Spinner />
              <Typography asChild variant="control">
                <span>Экспортируем...</span>
              </Typography>
            </span>
          ) : (
            'Скачать'
          )}
        </Button>
      </CardContent>
    </Card>
  )
}
