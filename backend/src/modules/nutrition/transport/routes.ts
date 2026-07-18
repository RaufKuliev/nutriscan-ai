import {
  apiErrorSchema,
  createMealEntryResponseSchema,
  exportFormatSchema,
  listMealEntriesResponseSchema,
  mealEntryCreateRequestSchema,
  photoUploadIntentRequestSchema,
  photoUploadIntentResponseSchema,
  recognizeMealPhotoRequestSchema,
  recognizeMealPhotoResponseSchema,
  streakResponseSchema,
  type MealEntryDto,
} from '@nutriscan-ai/contracts'
import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi'
import type { MiddlewareHandler } from 'hono'

import { AppError, validationErrorHook } from '../../../http/errors'
import type { AuthHttpEnv } from '../../auth'
import type { MealEntryRecord } from '../application/ports'
import type { NutritionService } from '../application/nutrition-service'

const errorResponseContent = { 'application/json': { schema: apiErrorSchema } }

const uploadUrlRoute = createRoute({
  method: 'post',
  path: '/photos/upload-url',
  request: {
    body: { content: { 'application/json': { schema: photoUploadIntentRequestSchema } } },
  },
  responses: {
    200: {
      content: { 'application/json': { schema: photoUploadIntentResponseSchema } },
      description: 'Presigned upload URL for a meal photo',
    },
    400: { content: errorResponseContent, description: 'Invalid payload' },
    401: { content: errorResponseContent, description: 'Invalid access token' },
  },
})

const recognizeRoute = createRoute({
  method: 'post',
  path: '/photos/recognize',
  request: {
    body: { content: { 'application/json': { schema: recognizeMealPhotoRequestSchema } } },
  },
  responses: {
    200: {
      content: { 'application/json': { schema: recognizeMealPhotoResponseSchema } },
      description: 'Recognized food items for the uploaded photo (empty items means no food detected)',
    },
    400: { content: errorResponseContent, description: 'Invalid payload' },
    401: { content: errorResponseContent, description: 'Invalid access token' },
    502: { content: errorResponseContent, description: 'Recognition provider unavailable after retries' },
  },
})

const createMealEntryRoute = createRoute({
  method: 'post',
  path: '/meal-entries',
  request: {
    body: { content: { 'application/json': { schema: mealEntryCreateRequestSchema } } },
  },
  responses: {
    201: {
      content: { 'application/json': { schema: createMealEntryResponseSchema } },
      description: 'Created meal entry',
    },
    400: { content: errorResponseContent, description: 'Invalid payload' },
    401: { content: errorResponseContent, description: 'Invalid access token' },
  },
})

const listMealEntriesRoute = createRoute({
  method: 'get',
  path: '/meal-entries',
  request: {
    query: z.object({
      from: z.string().datetime(),
      to: z.string().datetime(),
    }),
  },
  responses: {
    200: {
      content: { 'application/json': { schema: listMealEntriesResponseSchema } },
      description: 'Meal entries within the requested range',
    },
    400: { content: errorResponseContent, description: 'Invalid payload' },
    401: { content: errorResponseContent, description: 'Invalid access token' },
  },
})

const streakRoute = createRoute({
  method: 'get',
  path: '/streak',
  responses: {
    200: { content: { 'application/json': { schema: streakResponseSchema } }, description: 'Current streak' },
    401: { content: errorResponseContent, description: 'Invalid access token' },
  },
})

type CreateNutritionRoutesOptions = {
  requireAuth: MiddlewareHandler<AuthHttpEnv>
  service: NutritionService
}

export function createNutritionRoutes({ requireAuth, service }: CreateNutritionRoutesOptions) {
  const routes = new OpenAPIHono<AuthHttpEnv>({ defaultHook: validationErrorHook })
  routes.use('*', requireAuth)

  routes.openapi(uploadUrlRoute, async (c) => {
    const body = c.req.valid('json')
    const upload = await service.createPhotoUploadUrl({
      userId: c.var.user.id,
      filename: body.filename,
      contentType: body.contentType,
      byteSize: body.byteSize,
    })
    return c.json(upload, 200)
  })

  routes.openapi(recognizeRoute, async (c) => {
    const body = c.req.valid('json')
    try {
      const result = await service.recognizeMealPhoto({ userId: c.var.user.id, photoObjectKey: body.photoObjectKey })
      return c.json(result, 200)
    } catch (error) {
      if (error instanceof AppError) throw error
      throw new AppError(502, 'INTERNAL_ERROR', 'Распознавание фото временно недоступно', {
        cause: error instanceof Error ? error.message : String(error),
      })
    }
  })

  routes.openapi(createMealEntryRoute, async (c) => {
    const body = c.req.valid('json')
    const entry = await service.createMealEntry({
      userId: c.var.user.id,
      source: body.source,
      photoObjectKey: body.photoObjectKey,
      loggedAt: new Date(body.loggedAt),
      items: body.items,
    })
    return c.json({ entry: toMealEntryDto(entry) }, 201)
  })

  routes.openapi(listMealEntriesRoute, async (c) => {
    const query = c.req.valid('query')
    const entries = await service.listMealEntries({
      userId: c.var.user.id,
      from: new Date(query.from),
      to: new Date(query.to),
    })
    return c.json({ entries: entries.map(toMealEntryDto) }, 200)
  })

  routes.openapi(streakRoute, async (c) => {
    const streak = await service.getStreak(c.var.user.id)
    return c.json({ streak }, 200)
  })

  // Plain (non-openapi) route: the response body is a binary file, not a JSON
  // schema, so this bypasses OpenAPIHono's schema-driven response typing.
  routes.get('/export', async (c) => {
    const query = z
      .object({ from: z.string().datetime(), to: z.string().datetime(), format: exportFormatSchema })
      .safeParse({ from: c.req.query('from'), to: c.req.query('to'), format: c.req.query('format') })

    if (!query.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid export query parameters', {
        issues: query.error.issues,
      })
    }

    const { bytes, contentType, filename } = await service.exportMealEntries({
      userId: c.var.user.id,
      from: new Date(query.data.from),
      to: new Date(query.data.to),
      format: query.data.format,
    })

    c.header('Content-Type', contentType)
    c.header('Content-Disposition', `attachment; filename="${filename}"`)
    return c.body(bytes)
  })

  return routes
}

function toMealEntryDto(entry: MealEntryRecord): MealEntryDto {
  return {
    id: entry.id,
    source: entry.source,
    photoObjectKey: entry.photoObjectKey,
    loggedAt: entry.loggedAt.toISOString(),
    createdAt: entry.createdAt.toISOString(),
    items: entry.items.map((item) => ({
      id: item.id,
      name: item.name,
      weightGrams: item.weightGrams,
      calories: item.calories,
      proteinGrams: item.proteinGrams,
      fatGrams: item.fatGrams,
      carbGrams: item.carbGrams,
      aiSuggestion: item.aiSuggestion,
    })),
  }
}
