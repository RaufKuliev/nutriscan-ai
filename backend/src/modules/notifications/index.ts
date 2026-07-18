import type { DbClient } from '../../db'
import type { AppEnv } from '../../env'
import type { AuthHttpEnv } from '../auth'
import { NotificationsService } from './application/notifications-service'
import type { Clock } from './application/ports'
import {
  createPrismaPushSubscriptionRepository,
  createPrismaReminderSendLogRepository,
  createPrismaReminderTimeRepository,
} from './infrastructure/prisma-notifications-repository'
import { createWebPushSender } from './infrastructure/web-push-sender'
import { createNotificationsRoutes } from './transport/routes'
import type { MiddlewareHandler } from 'hono'

const systemClock: Clock = {
  now: () => new Date(),
}

export function createNotificationsService({
  clock = systemClock,
  db,
  env,
}: {
  clock?: Clock
  db: DbClient
  env: AppEnv
}): NotificationsService {
  // Follows the same "leave blank until configured" convention as nutrition's storage/
  // vision providers (docs/STORAGE.md): the module always mounts, but push sending is a
  // no-op (see NotificationsService.sendDueReminders) until VAPID_* env vars are set.
  const pushSender =
    env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT
      ? createWebPushSender({
          publicKey: env.VAPID_PUBLIC_KEY,
          privateKey: env.VAPID_PRIVATE_KEY,
          subject: env.VAPID_SUBJECT,
        })
      : null

  return new NotificationsService({
    clock,
    vapidPublicKey: env.VAPID_PUBLIC_KEY ?? null,
    pushSender,
    pushSubscriptionRepository: createPrismaPushSubscriptionRepository(db),
    reminderTimeRepository: createPrismaReminderTimeRepository(db),
    reminderSendLogRepository: createPrismaReminderSendLogRepository(db),
  })
}

type CreateNotificationsModuleOptions = {
  clock?: Clock
  db: DbClient
  env: AppEnv
  requireAuth: MiddlewareHandler<AuthHttpEnv>
}

export function createNotificationsModule({ clock, db, env, requireAuth }: CreateNotificationsModuleOptions) {
  const service = createNotificationsService({ clock, db, env })

  return {
    service,
    routes: createNotificationsRoutes({ requireAuth, service }),
  }
}
