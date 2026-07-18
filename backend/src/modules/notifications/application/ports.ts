import type { ReminderTimeRecord } from '../domain/due-reminder'

export type PushSubscriptionInput = {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

export type PushSubscriptionRecord = PushSubscriptionInput & {
  id: string
  userId: string
}

export type PushSubscriptionRepository = {
  upsert(userId: string, input: PushSubscriptionInput): Promise<PushSubscriptionRecord>
  removeByEndpoint(userId: string, endpoint: string): Promise<void>
  remove(id: string): Promise<void>
  listForUser(userId: string): Promise<PushSubscriptionRecord[]>
}

export type ReminderTimeRepository = {
  listForUser(userId: string): Promise<ReminderTimeRecord[]>
  listAll(): Promise<ReminderTimeRecord[]>
  create(userId: string, input: { hour: number; minute: number }): Promise<ReminderTimeRecord>
  remove(userId: string, id: string): Promise<void>
}

export type ReminderSendLogRepository = {
  listNotifiedReminderTimeIds(dateIso: string): Promise<Set<string>>
  recordSent(reminderTimeId: string, dateIso: string): Promise<void>
}

export type PushSendError = Error & { isGone: boolean }

export type PushSender = {
  send(subscription: PushSubscriptionInput, payload: string): Promise<void>
}

export type Clock = {
  now(): Date
}
