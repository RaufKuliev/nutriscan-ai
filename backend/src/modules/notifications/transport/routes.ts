import {
  apiErrorSchema,
  createReminderTimeResponseSchema,
  listReminderTimesResponseSchema,
  pushSubscriptionRequestSchema,
  pushUnsubscribeRequestSchema,
  reminderTimeCreateRequestSchema,
  vapidPublicKeyResponseSchema,
  type ReminderTimeDto,
} from '@nutriscan-ai/contracts'
import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi'
import type { MiddlewareHandler } from 'hono'

import { validationErrorHook } from '../../../http/errors'
import type { AuthHttpEnv } from '../../auth'
import type { NotificationsService } from '../application/notifications-service'
import type { ReminderTimeRecord } from '../domain/due-reminder'

const errorResponseContent = { 'application/json': { schema: apiErrorSchema } }

const vapidPublicKeyRoute = createRoute({
  method: 'get',
  path: '/vapid-public-key',
  responses: {
    200: { content: { 'application/json': { schema: vapidPublicKeyResponseSchema } }, description: 'VAPID public key' },
    401: { content: errorResponseContent, description: 'Invalid access token' },
  },
})

const subscribeRoute = createRoute({
  method: 'post',
  path: '/push-subscriptions',
  request: { body: { content: { 'application/json': { schema: pushSubscriptionRequestSchema } } } },
  responses: {
    201: { content: { 'application/json': { schema: z.object({ ok: z.literal(true) }) } }, description: 'Subscribed' },
    400: { content: errorResponseContent, description: 'Invalid payload' },
    401: { content: errorResponseContent, description: 'Invalid access token' },
  },
})

const unsubscribeRoute = createRoute({
  method: 'post',
  path: '/push-subscriptions/unsubscribe',
  request: { body: { content: { 'application/json': { schema: pushUnsubscribeRequestSchema } } } },
  responses: {
    200: { content: { 'application/json': { schema: z.object({ ok: z.literal(true) }) } }, description: 'Unsubscribed' },
    400: { content: errorResponseContent, description: 'Invalid payload' },
    401: { content: errorResponseContent, description: 'Invalid access token' },
  },
})

const listReminderTimesRoute = createRoute({
  method: 'get',
  path: '/reminder-times',
  responses: {
    200: {
      content: { 'application/json': { schema: listReminderTimesResponseSchema } },
      description: "User's configured reminder times",
    },
    401: { content: errorResponseContent, description: 'Invalid access token' },
  },
})

const createReminderTimeRoute = createRoute({
  method: 'post',
  path: '/reminder-times',
  request: { body: { content: { 'application/json': { schema: reminderTimeCreateRequestSchema } } } },
  responses: {
    201: {
      content: { 'application/json': { schema: createReminderTimeResponseSchema } },
      description: 'Created reminder time',
    },
    400: { content: errorResponseContent, description: 'Invalid payload' },
    401: { content: errorResponseContent, description: 'Invalid access token' },
  },
})

const deleteReminderTimeRoute = createRoute({
  method: 'delete',
  path: '/reminder-times/{id}',
  request: { params: z.object({ id: z.string().min(1) }) },
  responses: {
    204: { description: 'Reminder time removed' },
    401: { content: errorResponseContent, description: 'Invalid access token' },
  },
})

type CreateNotificationsRoutesOptions = {
  requireAuth: MiddlewareHandler<AuthHttpEnv>
  service: NotificationsService
}

export function createNotificationsRoutes({ requireAuth, service }: CreateNotificationsRoutesOptions) {
  const routes = new OpenAPIHono<AuthHttpEnv>({ defaultHook: validationErrorHook })
  routes.use('*', requireAuth)

  routes.openapi(vapidPublicKeyRoute, async (c) => {
    return c.json({ publicKey: service.getVapidPublicKey() }, 200)
  })

  routes.openapi(subscribeRoute, async (c) => {
    const body = c.req.valid('json')
    await service.subscribe(c.var.user.id, body)
    return c.json({ ok: true as const }, 201)
  })

  routes.openapi(unsubscribeRoute, async (c) => {
    const body = c.req.valid('json')
    await service.unsubscribe(c.var.user.id, body.endpoint)
    return c.json({ ok: true as const }, 200)
  })

  routes.openapi(listReminderTimesRoute, async (c) => {
    const reminderTimes = await service.listReminderTimes(c.var.user.id)
    return c.json({ reminderTimes: reminderTimes.map(toReminderTimeDto) }, 200)
  })

  routes.openapi(createReminderTimeRoute, async (c) => {
    const body = c.req.valid('json')
    const reminderTime = await service.createReminderTime(c.var.user.id, body)
    return c.json({ reminderTime: toReminderTimeDto(reminderTime) }, 201)
  })

  routes.openapi(deleteReminderTimeRoute, async (c) => {
    const { id } = c.req.valid('param')
    await service.deleteReminderTime(c.var.user.id, id)
    return c.body(null, 204)
  })

  return routes
}

function toReminderTimeDto(reminderTime: ReminderTimeRecord): ReminderTimeDto {
  return { id: reminderTime.id, hour: reminderTime.hour, minute: reminderTime.minute }
}
