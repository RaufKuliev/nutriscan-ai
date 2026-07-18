import {
  createReminderTimeResponseSchema,
  listReminderTimesResponseSchema,
  pushSubscriptionRequestSchema,
  pushUnsubscribeRequestSchema,
  reminderTimeCreateRequestSchema,
  vapidPublicKeyResponseSchema,
  type CreateReminderTimeResponse,
  type ListReminderTimesResponse,
  type PushSubscriptionRequest,
  type PushUnsubscribeRequest,
  type ReminderTimeCreateRequest,
  type VapidPublicKeyResponse,
} from '@nutriscan-ai/contracts'
import { z } from 'zod'
import type { AuthenticatedTransport } from '@/platform/api'

const okResponseSchema = z.object({ ok: z.literal(true) })

export class NotificationsApi {
  private readonly transport: AuthenticatedTransport

  constructor(transport: AuthenticatedTransport) {
    this.transport = transport
  }

  getVapidPublicKey(): Promise<VapidPublicKeyResponse> {
    return this.transport.request('/api/notifications/vapid-public-key', vapidPublicKeyResponseSchema)
  }

  async subscribe(input: PushSubscriptionRequest): Promise<void> {
    const payload = pushSubscriptionRequestSchema.parse(input)
    await this.transport.request('/api/notifications/push-subscriptions', okResponseSchema, {
      method: 'POST',
      body: payload,
    })
  }

  async unsubscribe(input: PushUnsubscribeRequest): Promise<void> {
    const payload = pushUnsubscribeRequestSchema.parse(input)
    await this.transport.request('/api/notifications/push-subscriptions/unsubscribe', okResponseSchema, {
      method: 'POST',
      body: payload,
    })
  }

  listReminderTimes(): Promise<ListReminderTimesResponse> {
    return this.transport.request('/api/notifications/reminder-times', listReminderTimesResponseSchema)
  }

  createReminderTime(input: ReminderTimeCreateRequest): Promise<CreateReminderTimeResponse> {
    const payload = reminderTimeCreateRequestSchema.parse(input)
    return this.transport.request('/api/notifications/reminder-times', createReminderTimeResponseSchema, {
      method: 'POST',
      body: payload,
    })
  }

  async deleteReminderTime(id: string): Promise<void> {
    await this.transport.raw(`/api/notifications/reminder-times/${id}`, { method: 'DELETE' })
  }
}
