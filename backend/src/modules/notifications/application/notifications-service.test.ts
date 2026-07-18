import { describe, expect, test } from 'bun:test'
import { NotificationsService } from './notifications-service'
import type {
  PushSender,
  PushSubscriptionInput,
  PushSubscriptionRecord,
  PushSubscriptionRepository,
  ReminderSendLogRepository,
  ReminderTimeRepository,
} from './ports'
import type { ReminderTimeRecord } from '../domain/due-reminder'

function createInMemoryRepositories(seedReminderTimes: ReminderTimeRecord[], seedSubscriptions: PushSubscriptionRecord[]) {
  const reminderTimes = new Map(seedReminderTimes.map((r) => [r.id, r]))
  const subscriptions = new Map(seedSubscriptions.map((s) => [s.id, s]))
  const sentLog = new Map<string, Set<string>>() // dateIso -> reminderTimeIds

  const reminderTimeRepository: ReminderTimeRepository = {
    async listForUser(userId) {
      return [...reminderTimes.values()].filter((r) => r.userId === userId)
    },
    async listAll() {
      return [...reminderTimes.values()]
    },
    async create(userId, input) {
      const record: ReminderTimeRecord = { id: crypto.randomUUID(), userId, ...input }
      reminderTimes.set(record.id, record)
      return record
    },
    async remove(userId, id) {
      const existing = reminderTimes.get(id)
      if (existing?.userId === userId) reminderTimes.delete(id)
    },
  }

  const pushSubscriptionRepository: PushSubscriptionRepository = {
    async upsert(userId, input) {
      const record: PushSubscriptionRecord = { id: crypto.randomUUID(), userId, ...input }
      subscriptions.set(record.id, record)
      return record
    },
    async removeByEndpoint(userId, endpoint) {
      for (const [id, sub] of subscriptions) {
        if (sub.userId === userId && sub.endpoint === endpoint) subscriptions.delete(id)
      }
    },
    async remove(id) {
      subscriptions.delete(id)
    },
    async listForUser(userId) {
      return [...subscriptions.values()].filter((s) => s.userId === userId)
    },
  }

  const reminderSendLogRepository: ReminderSendLogRepository = {
    async listNotifiedReminderTimeIds(dateIso) {
      return new Set(sentLog.get(dateIso) ?? [])
    },
    async recordSent(reminderTimeId, dateIso) {
      const set = sentLog.get(dateIso) ?? new Set<string>()
      set.add(reminderTimeId)
      sentLog.set(dateIso, set)
    },
  }

  return { reminderTimeRepository, pushSubscriptionRepository, reminderSendLogRepository, subscriptions }
}

function fakeSubscription(overrides: Partial<PushSubscriptionRecord> = {}): PushSubscriptionRecord {
  return {
    id: crypto.randomUUID(),
    userId: 'user-1',
    endpoint: 'https://push.example.com/endpoint-1',
    keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
    ...overrides,
  }
}

describe('NotificationsService.sendDueReminders', () => {
  test('sends to a due, subscribed user and does not re-send on a second run for the same slot', async () => {
    const now = new Date('2026-07-18T08:30:00.000Z')
    const reminderTime: ReminderTimeRecord = { id: 'reminder-1', userId: 'user-1', hour: 8, minute: 30 }
    const subscription = fakeSubscription()
    const { reminderTimeRepository, pushSubscriptionRepository, reminderSendLogRepository } =
      createInMemoryRepositories([reminderTime], [subscription])

    const sendCalls: PushSubscriptionInput[] = []
    const pushSender: PushSender = {
      async send(sub) {
        sendCalls.push(sub)
      },
    }

    const service = new NotificationsService({
      clock: { now: () => now },
      vapidPublicKey: 'public-key',
      pushSender,
      pushSubscriptionRepository,
      reminderTimeRepository,
      reminderSendLogRepository,
    })

    const firstRun = await service.sendDueReminders(now)
    expect(firstRun).toEqual({ dueCount: 1, sentCount: 1, removedStaleSubscriptionCount: 0 })
    expect(sendCalls).toHaveLength(1)

    // Second consecutive run for the same "now" must not re-send for the same slot.
    const secondRun = await service.sendDueReminders(now)
    expect(secondRun).toEqual({ dueCount: 0, sentCount: 0, removedStaleSubscriptionCount: 0 })
    expect(sendCalls).toHaveLength(1)
  })

  test('removes a stale/gone subscription and continues sending to the rest of the batch without erroring', async () => {
    const now = new Date('2026-07-18T08:30:00.000Z')
    const reminderTime: ReminderTimeRecord = { id: 'reminder-1', userId: 'user-1', hour: 8, minute: 30 }
    const staleSubscription = fakeSubscription({ id: 'stale-sub', endpoint: 'https://push.example.com/stale' })
    const healthySubscription = fakeSubscription({ id: 'healthy-sub', endpoint: 'https://push.example.com/healthy' })
    const { reminderTimeRepository, pushSubscriptionRepository, reminderSendLogRepository, subscriptions } =
      createInMemoryRepositories([reminderTime], [staleSubscription, healthySubscription])

    const sendCalls: string[] = []
    const pushSender: PushSender = {
      async send(sub) {
        sendCalls.push(sub.endpoint)
        if (sub.endpoint === staleSubscription.endpoint) {
          const goneError = new Error('Gone') as Error & { isGone: boolean }
          goneError.isGone = true
          throw goneError
        }
      },
    }

    const service = new NotificationsService({
      clock: { now: () => now },
      vapidPublicKey: 'public-key',
      pushSender,
      pushSubscriptionRepository,
      reminderTimeRepository,
      reminderSendLogRepository,
    })

    const result = await service.sendDueReminders(now)

    // Both subscriptions were attempted (the stale one didn't stop the batch), one send
    // succeeded, and the stale subscription was removed so future runs skip it.
    expect(sendCalls.sort()).toEqual([healthySubscription.endpoint, staleSubscription.endpoint].sort())
    expect(result).toEqual({ dueCount: 1, sentCount: 1, removedStaleSubscriptionCount: 1 })
    expect(subscriptions.has('stale-sub')).toBe(false)
    expect(subscriptions.has('healthy-sub')).toBe(true)
  })

  test('a non-gone send failure does not remove the subscription and does not stop the batch', async () => {
    const now = new Date('2026-07-18T08:30:00.000Z')
    const reminderTime: ReminderTimeRecord = { id: 'reminder-1', userId: 'user-1', hour: 8, minute: 30 }
    const flakySubscription = fakeSubscription({ id: 'flaky-sub' })
    const { reminderTimeRepository, pushSubscriptionRepository, reminderSendLogRepository, subscriptions } =
      createInMemoryRepositories([reminderTime], [flakySubscription])

    const pushSender: PushSender = {
      async send() {
        throw new Error('Network timeout')
      },
    }

    const service = new NotificationsService({
      clock: { now: () => now },
      vapidPublicKey: 'public-key',
      pushSender,
      pushSubscriptionRepository,
      reminderTimeRepository,
      reminderSendLogRepository,
    })

    const result = await service.sendDueReminders(now)
    expect(result).toEqual({ dueCount: 1, sentCount: 0, removedStaleSubscriptionCount: 0 })
    expect(subscriptions.has('flaky-sub')).toBe(true)
  })

  test('skips gracefully (no throw) when Web Push is not configured', async () => {
    const now = new Date('2026-07-18T08:30:00.000Z')
    const { reminderTimeRepository, pushSubscriptionRepository, reminderSendLogRepository } =
      createInMemoryRepositories([], [])

    const service = new NotificationsService({
      clock: { now: () => now },
      vapidPublicKey: null,
      pushSender: null,
      pushSubscriptionRepository,
      reminderTimeRepository,
      reminderSendLogRepository,
    })

    const result = await service.sendDueReminders(now)
    expect(result).toEqual({ dueCount: 0, sentCount: 0, removedStaleSubscriptionCount: 0 })
  })
})
