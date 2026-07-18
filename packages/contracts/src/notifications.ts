import { z } from 'zod'

export const pushSubscriptionRequestSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
})

export const pushUnsubscribeRequestSchema = z.object({
  endpoint: z.string().url(),
})

export const vapidPublicKeyResponseSchema = z.object({
  publicKey: z.string().nullable(),
})

export const reminderTimeCreateRequestSchema = z.object({
  hour: z.number().int().min(0).max(23),
  minute: z.number().int().min(0).max(59),
})

export const reminderTimeDtoSchema = z.object({
  id: z.string(),
  hour: z.number().int().min(0).max(23),
  minute: z.number().int().min(0).max(59),
})

export const listReminderTimesResponseSchema = z.object({
  reminderTimes: z.array(reminderTimeDtoSchema),
})

export const createReminderTimeResponseSchema = z.object({
  reminderTime: reminderTimeDtoSchema,
})

export type PushSubscriptionRequest = z.infer<typeof pushSubscriptionRequestSchema>
export type PushUnsubscribeRequest = z.infer<typeof pushUnsubscribeRequestSchema>
export type VapidPublicKeyResponse = z.infer<typeof vapidPublicKeyResponseSchema>
export type ReminderTimeCreateRequest = z.infer<typeof reminderTimeCreateRequestSchema>
export type ReminderTimeDto = z.infer<typeof reminderTimeDtoSchema>
export type ListReminderTimesResponse = z.infer<typeof listReminderTimesResponseSchema>
export type CreateReminderTimeResponse = z.infer<typeof createReminderTimeResponseSchema>
