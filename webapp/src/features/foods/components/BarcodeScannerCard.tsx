import { BrowserMultiFormatReader } from '@zxing/browser'
import { useEffect, useId, useRef, useState } from 'react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Typography } from '@/components/ui/typography'
import type { NutritionApi } from '@/features/nutrition'
import { useCreateMealEntryMutation } from '@/features/nutrition'
import type { FoodsApi } from '../api'
import { getCachedBarcodeFood, setCachedBarcodeFood } from '../barcode-cache'

type Draft = {
  name: string
  weightGrams: string
  calories: string
  proteinGrams: string
  fatGrams: string
  carbGrams: string
}

const emptyDraft: Draft = { name: '', weightGrams: '', calories: '', proteinGrams: '', fatGrams: '', carbGrams: '' }

type ScanState =
  | { step: 'idle' }
  | { step: 'scanning' }
  | { step: 'camera-error'; message: string }
  | { step: 'looking-up'; barcode: string }
  | { step: 'found'; barcode: string }
  | { step: 'not-found'; barcode: string }
  | { step: 'error'; message: string }

export function BarcodeScannerCard({ foodsApi, nutritionApi }: { foodsApi: FoodsApi; nutritionApi: NutritionApi }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [state, setState] = useState<ScanState>({ step: 'idle' })
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [saveError, setSaveError] = useState<string | null>(null)

  const createMealEntryMutation = useCreateMealEntryMutation({ api: nutritionApi })

  useEffect(() => {
    const video = videoRef.current
    // decodeOnceFromVideoDevice attaches the camera MediaStream directly to the video
    // element; stop its tracks on unmount so the camera light doesn't stay on if the
    // user navigates away mid-scan (decodeOnceFromVideoDevice has no manual stop()).
    return () => {
      const stream = video?.srcObject
      if (stream instanceof MediaStream) {
        for (const track of stream.getTracks()) track.stop()
      }
    }
  }, [])

  async function handleBarcodeDecoded(barcode: string) {
    const cached = getCachedBarcodeFood(barcode)
    if (cached) {
      setDraft({
        name: cached.name,
        weightGrams: String(cached.weightGrams),
        calories: String(cached.calories),
        proteinGrams: String(cached.proteinGrams),
        fatGrams: String(cached.fatGrams),
        carbGrams: String(cached.carbGrams),
      })
      setState({ step: 'found', barcode })
      return
    }

    setState({ step: 'looking-up', barcode })
    try {
      const { result } = await foodsApi.lookupBarcode(barcode)
      if (result) {
        setDraft({
          name: result.name,
          weightGrams: String(result.weightGrams),
          calories: String(result.calories),
          proteinGrams: String(result.proteinGrams),
          fatGrams: String(result.fatGrams),
          carbGrams: String(result.carbGrams),
        })
        setState({ step: 'found', barcode })
      } else {
        setDraft(emptyDraft)
        setState({ step: 'not-found', barcode })
      }
    } catch (caughtError) {
      setState({
        step: 'error',
        message: caughtError instanceof Error ? caughtError.message : 'Не удалось найти продукт по штрихкоду',
      })
    }
  }

  function stopCameraStream() {
    const stream = videoRef.current?.srcObject
    if (stream instanceof MediaStream) {
      for (const track of stream.getTracks()) track.stop()
    }
  }

  async function startCameraScan() {
    setState({ step: 'scanning' })
    try {
      const reader = new BrowserMultiFormatReader()
      const video = videoRef.current
      if (!video) return
      const result = await reader.decodeOnceFromVideoDevice(undefined, video)
      stopCameraStream()
      await handleBarcodeDecoded(result.getText())
    } catch (caughtError) {
      setState({
        step: 'camera-error',
        message:
          caughtError instanceof Error
            ? caughtError.message
            : 'Камера недоступна. Загрузите фото штрихкода или введите его вручную.',
      })
    }
  }

  async function handleFileUpload(file: File) {
    setState({ step: 'scanning' })
    const objectUrl = URL.createObjectURL(file)
    try {
      const reader = new BrowserMultiFormatReader()
      const result = await reader.decodeFromImageUrl(objectUrl)
      await handleBarcodeDecoded(result.getText())
    } catch {
      setState({
        step: 'camera-error',
        message: 'Не удалось распознать штрихкод на фото. Попробуйте другое фото или введите вручную.',
      })
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
  }

  async function saveDraft(barcode: string) {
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
        source: 'BARCODE',
        loggedAt: new Date().toISOString(),
        items: [parsed],
      })
      // E2: cache a manually-entered result for barcodes Open Food Facts didn't have,
      // so re-scanning the same code next time skips the network lookup entirely.
      if (state.step === 'not-found') {
        setCachedBarcodeFood(barcode, parsed)
      }
      setDraft(emptyDraft)
      setState({ step: 'idle' })
    } catch (caughtError) {
      setSaveError(caughtError instanceof Error ? caughtError.message : 'Не удалось сохранить продукт')
    }
  }

  return (
    <Card data-testid="barcode-scanner-card">
      <CardHeader>
        <CardTitle>Сканер штрихкода</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => void startCameraScan()}>
            Сканировать камерой
          </Button>
          <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
            Загрузить фото штрихкода
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label="Загрузить фото штрихкода"
            onChange={(event) => {
              const file = event.target.files?.[0]
              // Reset so re-selecting the identical file (e.g. re-scanning the same
              // barcode photo) still fires a change event next time.
              event.target.value = ''
              if (file) void handleFileUpload(file)
            }}
          />
        </div>

        <video ref={videoRef} className="w-full max-w-sm rounded-md" muted playsInline />

        {state.step === 'scanning' && (
          <div className="flex items-center gap-2" role="status">
            <Spinner />
            <Typography variant="bodySm" tone="muted">
              Сканирование...
            </Typography>
          </div>
        )}

        {state.step === 'looking-up' && (
          <div className="flex items-center gap-2" role="status">
            <Spinner />
            <Typography variant="bodySm" tone="muted">
              Ищем штрихкод {state.barcode}...
            </Typography>
          </div>
        )}

        {state.step === 'camera-error' && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Камера недоступна</AlertTitle>
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        )}

        {state.step === 'error' && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Что-то пошло не так</AlertTitle>
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        )}

        {state.step === 'not-found' && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Продукт не найден в базе Open Food Facts</AlertTitle>
            <AlertDescription>
              Введите название и БЖУ вручную — мы запомним этот штрихкод для следующего раза.
            </AlertDescription>
          </Alert>
        )}

        {(state.step === 'found' || state.step === 'not-found') && (
          <BarcodeDraftForm
            draft={draft}
            onChange={setDraft}
            onSave={() => void saveDraft(state.barcode)}
            error={saveError}
          />
        )}
      </CardContent>
    </Card>
  )
}

function BarcodeDraftForm({
  draft,
  onChange,
  onSave,
  error,
}: {
  draft: Draft
  onChange: (draft: Draft) => void
  onSave: () => void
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
        <Input id={nameId} value={draft.name} onChange={(event) => onChange({ ...draft, name: event.target.value })} />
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
      <Button type="button" onClick={onSave}>
        Сохранить в дневник
      </Button>
    </FieldGroup>
  )
}
