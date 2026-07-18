import type { ExportFormat, FoodItem } from '@nutriscan-ai/contracts'

import { AppError } from '../../../http/errors'
import { calculateStreak } from '../domain/streak'
import type {
  CreateMealEntryInput,
  Clock,
  ExportWriter,
  MealEntryRecord,
  MealRepository,
  VisionProvider,
} from './ports'

export type StorageObjectReader = {
  getObjectBytes(key: string): Promise<{ bytes: Uint8Array; contentType: string }>
}

export type CreateUploadUrl = (input: {
  key: string
  contentType: string
  byteSize: number
}) => Promise<{
  key: string
  uploadUrl: string
  method: 'PUT'
  headers: Record<string, string>
  contentLength: number
  expiresAt: string
}>

export type ObjectKeyForPhoto = (input: { userId: string; filename: string }) => string
export type IsOwnedPhotoObjectKey = (input: { userId: string; photoObjectKey: string }) => boolean

type NutritionServiceDeps = {
  clock: Clock
  // Photo upload/recognition are only wired when SPACES_*/OPENROUTER_* env vars are
  // configured (see docs/STORAGE.md's "leave blank until needed" convention this
  // template already uses for storage). Null here means those two routes fail with
  // a clear runtime error instead of the whole app refusing to start without them.
  createUploadUrl: CreateUploadUrl | null
  objectKeyForPhoto: ObjectKeyForPhoto
  // Guards against IDOR: without this, any authenticated user could pass another
  // user's photoObjectKey to /photos/recognize and have their private photo described.
  isOwnedPhotoObjectKey: IsOwnedPhotoObjectKey
  repository: MealRepository
  storageReader: StorageObjectReader | null
  visionProvider: VisionProvider | null
  exportWriter: ExportWriter
}

export class NutritionService {
  constructor(private readonly deps: NutritionServiceDeps) {}

  async createPhotoUploadUrl(input: { userId: string; filename: string; contentType: string; byteSize: number }) {
    if (!this.deps.createUploadUrl) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Photo storage is not configured (SPACES_* env vars)')
    }

    const key = this.deps.objectKeyForPhoto({ userId: input.userId, filename: input.filename })
    return this.deps.createUploadUrl({ key, contentType: input.contentType, byteSize: input.byteSize })
  }

  async recognizeMealPhoto(input: { userId: string; photoObjectKey: string }): Promise<{ items: FoodItem[] }> {
    if (!this.deps.storageReader || !this.deps.visionProvider) {
      throw new AppError(
        500,
        'INTERNAL_ERROR',
        'Photo recognition is not configured (SPACES_*/OPENROUTER_* env vars)',
      )
    }

    if (!this.deps.isOwnedPhotoObjectKey({ userId: input.userId, photoObjectKey: input.photoObjectKey })) {
      throw new AppError(403, 'FORBIDDEN', 'photoObjectKey does not belong to the current user')
    }

    const { bytes, contentType } = await this.deps.storageReader.getObjectBytes(input.photoObjectKey)
    const items = await this.deps.visionProvider.recognizeFood({ imageBytes: bytes, contentType })
    return { items }
  }

  async createMealEntry(input: CreateMealEntryInput): Promise<MealEntryRecord> {
    if (input.source === 'PHOTO' && !input.photoObjectKey) {
      throw new AppError(400, 'VALIDATION_ERROR', 'photoObjectKey is required when source is PHOTO')
    }

    if (
      input.photoObjectKey &&
      !this.deps.isOwnedPhotoObjectKey({ userId: input.userId, photoObjectKey: input.photoObjectKey })
    ) {
      throw new AppError(403, 'FORBIDDEN', 'photoObjectKey does not belong to the current user')
    }

    return this.deps.repository.createMealEntry({
      ...input,
      loggedAt: input.loggedAt ?? this.deps.clock.now(),
    })
  }

  async listMealEntries(input: { userId: string; from: Date; to: Date }): Promise<MealEntryRecord[]> {
    return this.deps.repository.listMealEntries(input)
  }

  async getStreak(userId: string): Promise<number> {
    const timestamps = await this.deps.repository.listLoggedAtTimestamps(userId)
    return calculateStreak(timestamps, this.deps.clock.now())
  }

  async exportMealEntries(input: {
    userId: string
    from: Date
    to: Date
    format: ExportFormat
  }): Promise<{ bytes: Uint8Array<ArrayBuffer>; contentType: string; filename: string }> {
    // Reuses the same read path as listMealEntries (Phase 2/3) — export only differs
    // in output shape (file), not in how meal entries are fetched.
    const entries = await this.deps.repository.listMealEntries(input)
    const rangeLabel = `${isoDate(input.from)}_${isoDate(input.to)}`

    if (input.format === 'xlsx') {
      const bytes = await this.deps.exportWriter.toXlsx(entries)
      return {
        bytes,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `nutriscan-export-${rangeLabel}.xlsx`,
      }
    }

    const bytes = this.deps.exportWriter.toCsv(entries)
    return { bytes, contentType: 'text/csv; charset=utf-8', filename: `nutriscan-export-${rangeLabel}.csv` }
  }
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}
