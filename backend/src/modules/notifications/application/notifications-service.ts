import { selectDueReminderTimes } from '../domain/due-reminder'
import type {
  Clock,
  PushSender,
  PushSubscriptionInput,
  PushSubscriptionRepository,
  ReminderSendLogRepository,
  ReminderTimeRepository,
} from './ports'

type NotificationsServiceDeps = {
  clock: Clock
  vapidPublicKey: string | null
  pushSender: PushSender | null
  pushSubscriptionRepository: PushSubscriptionRepository
  reminderTimeRepository: ReminderTimeRepository
  reminderSendLogRepository: ReminderSendLogRepository
}

export type SendDueRemindersResult = {
  dueCount: number
  sentCount: number
  removedStaleSubscriptionCount: number
}

export class NotificationsService {
  constructor(private readonly deps: NotificationsServiceDeps) {}

  getVapidPublicKey(): string | null {
    return this.deps.vapidPublicKey
  }

  async subscribe(userId: string, input: PushSubscriptionInput) {
    return this.deps.pushSubscriptionRepository.upsert(userId, input)
  }

  async unsubscribe(userId: string, endpoint: string) {
    await this.deps.pushSubscriptionRepository.removeByEndpoint(userId, endpoint)
  }

  async listReminderTimes(userId: string) {
    return this.deps.reminderTimeRepository.listForUser(userId)
  }

  async createReminderTime(userId: string, input: { hour: number; minute: number }) {
    return this.deps.reminderTimeRepository.create(userId, input)
  }

  async deleteReminderTime(userId: string, id: string) {
    await this.deps.reminderTimeRepository.remove(userId, id)
  }

  async sendDueReminders(now: Date = this.deps.clock.now()): Promise<SendDueRemindersResult> {
    if (!this.deps.pushSender) {
      console.log('notifications:push:send-due skipped — Web Push is not configured (VAPID_* env vars).')
      return { dueCount: 0, sentCount: 0, removedStaleSubscriptionCount: 0 }
    }

    const todayIso = now.toISOString().slice(0, 10)
    const [allReminderTimes, notifiedReminderTimeIds] = await Promise.all([
      this.deps.reminderTimeRepository.listAll(),
      this.deps.reminderSendLogRepository.listNotifiedReminderTimeIds(todayIso),
    ])

    const dueReminderTimes = selectDueReminderTimes(allReminderTimes, notifiedReminderTimeIds, now)

    let sentCount = 0
    let removedStaleSubscriptionCount = 0
    const payload = JSON.stringify({
      title: 'NutriScan AI',
      body: 'Не забудьте залогировать приём пищи!',
    })

    for (const reminderTime of dueReminderTimes) {
      const subscriptions = await this.deps.pushSubscriptionRepository.listForUser(reminderTime.userId)

      for (const subscription of subscriptions) {
        try {
          await this.deps.pushSender.send(subscription, payload)
          sentCount += 1
        } catch (error) {
          if (isGoneError(error)) {
            await this.deps.pushSubscriptionRepository.remove(subscription.id)
            removedStaleSubscriptionCount += 1
          } else {
            console.error(
              `notifications:push:send-due failed to send to subscription ${subscription.id}:`,
              error instanceof Error ? error.message : error,
            )
          }
          // A single failing subscription must not stop the rest of the batch.
        }
      }

      await this.deps.reminderSendLogRepository.recordSent(reminderTime.id, todayIso)
    }

    return { dueCount: dueReminderTimes.length, sentCount, removedStaleSubscriptionCount }
  }
}

function isGoneError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'isGone' in error && (error as { isGone: unknown }).isGone === true
}
