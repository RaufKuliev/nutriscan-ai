import {
  apiErrorSchema,
  barcodeLookupResponseSchema,
  createFavoriteFoodResponseSchema,
  favoriteFoodInputSchema,
  listFavoriteFoodsResponseSchema,
  searchFoodsResponseSchema,
} from '@nutriscan-ai/contracts'
import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi'
import type { MiddlewareHandler } from 'hono'

import { validationErrorHook } from '../../../http/errors'
import type { AuthHttpEnv } from '../../auth'
import type { FoodsService } from '../application/foods-service'

const errorResponseContent = { 'application/json': { schema: apiErrorSchema } }

const searchRoute = createRoute({
  method: 'get',
  path: '/search',
  request: {
    query: z.object({ query: z.string().min(1).max(200) }),
  },
  responses: {
    200: { content: { 'application/json': { schema: searchFoodsResponseSchema } }, description: 'Search results' },
    400: { content: errorResponseContent, description: 'Invalid payload' },
    401: { content: errorResponseContent, description: 'Invalid access token' },
  },
})

const barcodeRoute = createRoute({
  method: 'get',
  path: '/barcode/{barcode}',
  request: {
    params: z.object({ barcode: z.string().min(1).max(64) }),
  },
  responses: {
    200: {
      content: { 'application/json': { schema: barcodeLookupResponseSchema } },
      description: 'Barcode lookup result (null result means not found)',
    },
    401: { content: errorResponseContent, description: 'Invalid access token' },
  },
})

const listFavoritesRoute = createRoute({
  method: 'get',
  path: '/favorites',
  responses: {
    200: {
      content: { 'application/json': { schema: listFavoriteFoodsResponseSchema } },
      description: "User's favorite foods",
    },
    401: { content: errorResponseContent, description: 'Invalid access token' },
  },
})

const createFavoriteRoute = createRoute({
  method: 'post',
  path: '/favorites',
  request: {
    body: { content: { 'application/json': { schema: favoriteFoodInputSchema } } },
  },
  responses: {
    201: {
      content: { 'application/json': { schema: createFavoriteFoodResponseSchema } },
      description: 'Created favorite',
    },
    400: { content: errorResponseContent, description: 'Invalid payload' },
    401: { content: errorResponseContent, description: 'Invalid access token' },
  },
})

type CreateFoodsRoutesOptions = {
  requireAuth: MiddlewareHandler<AuthHttpEnv>
  service: FoodsService
}

export function createFoodsRoutes({ requireAuth, service }: CreateFoodsRoutesOptions) {
  const routes = new OpenAPIHono<AuthHttpEnv>({ defaultHook: validationErrorHook })
  routes.use('*', requireAuth)

  routes.openapi(searchRoute, async (c) => {
    const { query } = c.req.valid('query')
    const results = await service.search(query)
    return c.json({ results }, 200)
  })

  routes.openapi(barcodeRoute, async (c) => {
    const { barcode } = c.req.valid('param')
    const result = await service.lookupBarcode(barcode)
    return c.json({ result }, 200)
  })

  routes.openapi(listFavoritesRoute, async (c) => {
    const favorites = await service.listFavorites(c.var.user.id)
    return c.json({ favorites }, 200)
  })

  routes.openapi(createFavoriteRoute, async (c) => {
    const body = c.req.valid('json')
    const favorite = await service.createFavorite({ userId: c.var.user.id, ...body })
    return c.json({ favorite }, 201)
  })

  return routes
}
