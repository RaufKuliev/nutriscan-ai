import {
  apiErrorSchema,
  profileResponseSchema,
  profileUpsertRequestSchema,
  type ProfileDto,
} from '@nutriscan-ai/contracts'
import { createRoute, OpenAPIHono } from '@hono/zod-openapi'
import type { MiddlewareHandler } from 'hono'

import { validationErrorHook } from '../../../http/errors'
import type { AuthHttpEnv } from '../../auth'
import type { ProfileDtoResult } from '../application/profile-service'
import type { ProfileService } from '../application/profile-service'

const errorResponseContent = { 'application/json': { schema: apiErrorSchema } }

const getProfileRoute = createRoute({
  method: 'get',
  path: '/',
  responses: {
    200: { content: { 'application/json': { schema: profileResponseSchema } }, description: 'Current profile' },
    401: { content: errorResponseContent, description: 'Invalid access token' },
  },
})

const upsertProfileRoute = createRoute({
  method: 'put',
  path: '/',
  request: {
    body: { content: { 'application/json': { schema: profileUpsertRequestSchema } } },
  },
  responses: {
    200: { content: { 'application/json': { schema: profileResponseSchema } }, description: 'Saved profile' },
    400: { content: errorResponseContent, description: 'Invalid payload' },
    401: { content: errorResponseContent, description: 'Invalid access token' },
  },
})

type CreateProfileRoutesOptions = {
  requireAuth: MiddlewareHandler<AuthHttpEnv>
  service: ProfileService
}

export function createProfileRoutes({ requireAuth, service }: CreateProfileRoutesOptions) {
  const routes = new OpenAPIHono<AuthHttpEnv>({ defaultHook: validationErrorHook })
  routes.use('*', requireAuth)

  routes.openapi(getProfileRoute, async (c) => {
    const profile = await service.getProfile(c.var.user.id)
    return c.json({ profile: profile ? toProfileDto(profile) : null }, 200)
  })

  routes.openapi(upsertProfileRoute, async (c) => {
    const body = c.req.valid('json')
    const profile = await service.upsertProfile({
      userId: c.var.user.id,
      gender: body.gender,
      birthDate: new Date(`${body.birthDate}T00:00:00.000Z`),
      heightCm: body.heightCm,
      weightKg: body.weightKg,
      activityLevel: body.activityLevel,
      goal: body.goal,
      manualNormOverride: body.manualNormOverride ?? null,
    })
    return c.json({ profile: toProfileDto(profile) }, 200)
  })

  return routes
}

function toProfileDto(profile: ProfileDtoResult): ProfileDto {
  return {
    gender: profile.gender,
    birthDate: profile.birthDate.toISOString().slice(0, 10),
    heightCm: profile.heightCm,
    weightKg: profile.weightKg,
    activityLevel: profile.activityLevel,
    goal: profile.goal,
    manualNormOverride: profile.manualNormOverride,
    computedNorm: profile.computedNorm,
    effectiveNorm: profile.effectiveNorm,
  }
}
