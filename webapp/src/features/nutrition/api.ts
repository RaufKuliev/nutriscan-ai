import {
  createMealEntryResponseSchema,
  listMealEntriesResponseSchema,
  mealEntryCreateRequestSchema,
  photoUploadIntentRequestSchema,
  photoUploadIntentResponseSchema,
  recognizeMealPhotoRequestSchema,
  recognizeMealPhotoResponseSchema,
  streakResponseSchema,
  type CreateMealEntryResponse,
  type ExportFormat,
  type ListMealEntriesResponse,
  type MealEntryCreateRequest,
  type PhotoUploadIntentRequest,
  type PhotoUploadIntentResponse,
  type RecognizeMealPhotoRequest,
  type RecognizeMealPhotoResponse,
  type StreakResponse,
} from '@nutriscan-ai/contracts'
import type { AuthenticatedTransport } from '@/platform/api'

export class NutritionApi {
  private readonly transport: AuthenticatedTransport

  constructor(transport: AuthenticatedTransport) {
    this.transport = transport
  }

  requestPhotoUploadUrl(input: PhotoUploadIntentRequest): Promise<PhotoUploadIntentResponse> {
    const payload = photoUploadIntentRequestSchema.parse(input)
    return this.transport.request('/api/nutrition/photos/upload-url', photoUploadIntentResponseSchema, {
      method: 'POST',
      body: payload,
    })
  }

  async uploadPhotoBytes(upload: PhotoUploadIntentResponse, file: Blob) {
    if (file.size !== upload.contentLength) {
      throw new Error('File size does not match the requested upload size')
    }

    const response = await fetch(upload.uploadUrl, {
      method: upload.method,
      headers: upload.headers,
      body: file,
    })

    if (!response.ok) {
      throw new Error(`Photo upload failed with status ${response.status}`)
    }
  }

  recognizePhoto(input: RecognizeMealPhotoRequest): Promise<RecognizeMealPhotoResponse> {
    const payload = recognizeMealPhotoRequestSchema.parse(input)
    return this.transport.request('/api/nutrition/photos/recognize', recognizeMealPhotoResponseSchema, {
      method: 'POST',
      body: payload,
    })
  }

  createMealEntry(input: MealEntryCreateRequest): Promise<CreateMealEntryResponse> {
    const payload = mealEntryCreateRequestSchema.parse(input)
    return this.transport.request('/api/nutrition/meal-entries', createMealEntryResponseSchema, {
      method: 'POST',
      body: payload,
    })
  }

  listMealEntries(range: { from: string; to: string }): Promise<ListMealEntriesResponse> {
    const query = new URLSearchParams(range).toString()
    return this.transport.request(`/api/nutrition/meal-entries?${query}`, listMealEntriesResponseSchema)
  }

  getStreak(): Promise<StreakResponse> {
    return this.transport.request('/api/nutrition/streak', streakResponseSchema)
  }

  async exportMealEntries(input: {
    from: string
    to: string
    format: ExportFormat
  }): Promise<{ blob: Blob; filename: string }> {
    const query = new URLSearchParams(input).toString()
    const response = await this.transport.raw(`/api/nutrition/export?${query}`)
    const disposition = response.headers.get('content-disposition') ?? ''
    const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `nutriscan-export.${input.format}`
    const blob = await response.blob()
    return { blob, filename }
  }
}
