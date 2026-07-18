import type { DbClient } from '../../db'
import type { AppEnv } from '../../env'
import type { AuthHttpEnv } from '../auth'
import { FoodsService } from './application/foods-service'
import { createOpenFoodFactsProvider } from './infrastructure/open-food-facts-provider'
import { createPrismaFavoriteFoodRepository } from './infrastructure/favorite-food-repository'
import { createUsdaProvider } from './infrastructure/usda-provider'
import { createFoodsRoutes } from './transport/routes'
import type { MiddlewareHandler } from 'hono'

type CreateFoodsModuleOptions = {
  db: DbClient
  env: AppEnv
  requireAuth: MiddlewareHandler<AuthHttpEnv>
}

export function createFoodsModule({ db, env, requireAuth }: CreateFoodsModuleOptions) {
  const service = new FoodsService({
    favoritesRepository: createPrismaFavoriteFoodRepository(db),
    openFoodFacts: createOpenFoodFactsProvider(),
    usda: createUsdaProvider(env.USDA_API_KEY ? { apiKey: env.USDA_API_KEY } : undefined),
  })

  return {
    service,
    routes: createFoodsRoutes({ requireAuth, service }),
  }
}
