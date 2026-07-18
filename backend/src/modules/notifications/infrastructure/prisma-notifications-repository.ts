import type { DbClient } from '../../../db'
import type { ReminderTimeRecord } from '../domain/due-reminder'
import type {
  PushSubscriptionInput,
  PushSubscriptionRecord,
  PushSubscriptionRepository,
  ReminderSendLogRepository,
  ReminderTimeRepository,
} from '../application/ports'

export function createPrismaPushSubscriptionRepository(db: DbClient): PushSubscriptionRepository {
  return {
    async upsert(userId: string, input: PushSubscriptionInput): Promise<PushSubscriptionRecord> {
      const record = await db.pushSubscription.upsert({
        where: { endpoint: input.endpoint },
        create: { userId, endpoint: input.endpoint, p256dh: input.keys.p256dh, auth: input.keys.auth },
        update: { userId, p256dh: input.keys.p256dh, auth: input.keys.auth },
      })
      return toPushSubscriptionRecord(record)
    },

    async removeByEndpoint(userId: string, endpoint: string): Promise<void> {
      await db.pushSubscription.deleteMany({ where: { userId, endpoint } })
    },

    async remove(id: string): Promise<void> {
      await db.pushSubscription.deleteMany({ where: { id } })
    },

    async listForUser(userId: string): Promise<PushSubscriptionRecord[]> {
      const records = await db.pushSubscription.findMany({ where: { userId } })
      return records.map(toPushSubscriptionRecord)
    },
  }
}

export function createPrismaReminderTimeRepository(db: DbClient): ReminderTimeRepository {
  return {
    async listForUser(userId: string): Promise<ReminderTimeRecord[]> {
      const records = await db.reminderTime.findMany({ where: { userId }, orderBy: [{ hour: 'asc' }, { minute: 'asc' }] })
      return records.map(toReminderTimeRecord)
    },

    async listAll(): Promise<ReminderTimeRecord[]> {
      const records = await db.reminderTime.findMany()
      return records.map(toReminderTimeRecord)
    },

    async create(userId: string, input: { hour: number; minute: number }): Promise<ReminderTimeRecord> {
      const record = await db.reminderTime.create({ data: { userId, hour: input.hour, minute: input.minute } })
      return toReminderTimeRecord(record)
    },

    async remove(userId: string, id: string): Promise<void> {
      await db.reminderTime.deleteMany({ where: { id, userId } })
    },
  }
}

export function createPrismaReminderSendLogRepository(db: DbClient): ReminderSendLogRepository {
  return {
    async listNotifiedReminderTimeIds(dateIso: string): Promise<Set<string>> {
      const records = await db.reminderSendLog.findMany({
        where: { sentDate: new Date(`${dateIso}T00:00:00.000Z`) },
        select: { reminderTimeId: true },
      })
      return new Set(records.map((record) => record.reminderTimeId))
    },

    async recordSent(reminderTimeId: string, dateIso: string): Promise<void> {
      await db.reminderSendLog.upsert({
        where: { reminderTimeId_sentDate: { reminderTimeId, sentDate: new Date(`${dateIso}T00:00:00.000Z`) } },
        create: { reminderTimeId, sentDate: new Date(`${dateIso}T00:00:00.000Z`) },
        update: {},
      })
    },
  }
}

type PrismaPushSubscription = { id: string; userId: string; endpoint: string; p256dh: string; auth: string }

function toPushSubscriptionRecord(record: PrismaPushSubscription): PushSubscriptionRecord {
  return {
    id: record.id,
    userId: record.userId,
    endpoint: record.endpoint,
    keys: { p256dh: record.p256dh, auth: record.auth },
  }
}

type PrismaReminderTime = { id: string; userId: string; hour: number; minute: number }

function toReminderTimeRecord(record: PrismaReminderTime): ReminderTimeRecord {
  return { id: record.id, userId: record.userId, hour: record.hour, minute: record.minute }
}
