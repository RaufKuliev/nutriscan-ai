import type { DbClient } from '../../db'
import type { AppEnv } from '../../env'
import { createStorageObjectKey, createStorageServiceFromEnv } from '../../storage/service'
import type { AuthHttpEnv } from '../auth'
import { NutritionService } from './application/nutrition-service'
import type { Clock } from './application/ports'
import { createExcelJsExportWriter } from './infrastructure/export-writer'
import { createPrismaMealRepository } from './infrastructure/meal-repository'
import { createOpenRouterVisionProvider } from './infrastructure/vision-provider'
import { createNutritionRoutes } from './transport/routes'
import type { MiddlewareHandler } from 'hono'

type CreateNutritionModuleOptions = {
  clock?: Clock
  db: DbClient
  env: AppEnv
  requireAuth: MiddlewareHandler<AuthHttpEnv>
}

const systemClock: Clock = {
  now: () => new Date(),
}

const MEAL_PHOTOS_NAMESPACE = 'meal-photos'

export function createNutritionModule({ clock = systemClock, db, env, requireAuth }: CreateNutritionModuleOptions) {
  // Both storage and the vision provider follow this template's existing
  // "leave blank until the product needs it" convention (docs/STORAGE.md):
  // the module always mounts, but photo upload/recognition fail with a clear
  // runtime error if SPACES_*/OPENROUTER_* aren't configured, rather than the
  // whole app refusing to start (see NutritionService's null checks).
  const storage = createStorageServiceFromEnv(env)
  const visionProvider =
    env.OPENROUTER_API_KEY && env.OPENROUTER_MODEL
      ? createOpenRouterVisionProvider({ apiKey: env.OPENROUTER_API_KEY, model: env.OPENROUTER_MODEL })
      : null

  const service = new NutritionService({
    clock,
    createUploadUrl: storage ? (input) => storage.createUploadUrl({ ...input, visibility: 'private' }) : null,
    objectKeyForPhoto: ({ userId, filename }) =>
      createStorageObjectKey({ namespace: MEAL_PHOTOS_NAMESPACE, ownerId: userId, filename }),
    isOwnedPhotoObjectKey: ({ userId, photoObjectKey }) =>
      photoObjectKey.startsWith(`${MEAL_PHOTOS_NAMESPACE}/${userId}/`),
    repository: createPrismaMealRepository(db),
    storageReader: storage,
    visionProvider,
    exportWriter: createExcelJsExportWriter(),
  })

  return {
    service,
    routes: createNutritionRoutes({ requireAuth, service }),
  }
}
