import type { DbClient } from '../../db'
import type { AuthHttpEnv } from '../auth'
import { ProfileService } from './application/profile-service'
import type { Clock } from './application/ports'
import { createPrismaProfileRepository } from './infrastructure/profile-repository'
import { createProfileRoutes } from './transport/routes'
import type { MiddlewareHandler } from 'hono'

type CreateProfileModuleOptions = {
  clock?: Clock
  db: DbClient
  requireAuth: MiddlewareHandler<AuthHttpEnv>
}

const systemClock: Clock = {
  now: () => new Date(),
}

export function createProfileModule({ clock = systemClock, db, requireAuth }: CreateProfileModuleOptions) {
  const service = new ProfileService(createPrismaProfileRepository(db), clock)

  return {
    service,
    routes: createProfileRoutes({ requireAuth, service }),
  }
}
