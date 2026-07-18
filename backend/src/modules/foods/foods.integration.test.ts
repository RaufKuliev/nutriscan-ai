import { afterAll, beforeEach, describe, expect, test } from 'bun:test'

import { createApp } from '../../app'
import { createPrisma } from '../../db'
import type { AppEnv } from '../../env'

const databaseUrl = process.env.TEST_DATABASE_URL

const maybeDescribe = databaseUrl ? describe : describe.skip

maybeDescribe('foods API integration (real Open Food Facts + USDA)', () => {
  const env: AppEnv = {
    PORT: 3000,
    DATABASE_URL: databaseUrl!,
    JWT_SECRET: '12345678901234567890123456789012',
    CORS_ORIGINS: ['http://localhost:5173'],
    ACCESS_TOKEN_TTL_SECONDS: 60,
    REFRESH_TOKEN_TTL_DAYS: 30,
    REFRESH_REUSE_GRACE_SECONDS: 10,
    SESSION_ABSOLUTE_TTL_DAYS: 90,
    SESSION_RETENTION_DAYS: 7,
    AUTH_BODY_LIMIT_BYTES: 64 * 1024,
    AUTH_RATE_LIMIT_MAX: 60,
    AUTH_RATE_LIMIT_WINDOW_SECONDS: 60,
    SHUTDOWN_GRACE_SECONDS: 20,
    TRUST_PROXY: false,
    COOKIE_SECURE: false,
    SPACES_UPLOAD_MAX_BYTES: 10 * 1024 * 1024,
    SPACES_UPLOAD_URL_TTL_SECONDS: 900,
    SPACES_DOWNLOAD_URL_TTL_SECONDS: 300,
    SPACES_FORCE_PATH_STYLE: false,
    SPACES_PUBLIC_CACHE_CONTROL: 'public, max-age=31536000, immutable',
  }
  const prisma = createPrisma(databaseUrl!)
  const app = createApp({ env, prisma })

  beforeEach(async () => {
    await prisma.favoriteFood.deleteMany()
    await prisma.authSession.deleteMany()
    await prisma.user.deleteMany()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  async function registerAndAuthenticate() {
    const email = `foods-test-${crypto.randomUUID()}@example.com`
    const response = await app.request('/api/auth/token/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'password123', displayName: 'Foods Tester' }),
    })
    const body = await response.json()
    return body.accessToken as string
  }

  test('searches Open Food Facts + USDA and returns plausible combined results (R11)', async () => {
    const accessToken = await registerAndAuthenticate()
    const response = await app.request('/api/foods/search?query=banana', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(response.status).toBe(200)
    const body = await response.json()

    console.log(`Food search for "banana" returned ${body.results.length} results`)
    expect(body.results.length).toBeGreaterThan(0)
    for (const result of body.results) {
      expect(['OPEN_FOOD_FACTS', 'USDA']).toContain(result.source)
      expect(result.name.length).toBeGreaterThan(0)
      expect(result.calories).toBeGreaterThanOrEqual(0)
    }
  }, 20_000)

  test('looks up a known barcode on Open Food Facts', async () => {
    const accessToken = await registerAndAuthenticate()
    // Nutella's well-known, stable EAN barcode.
    const response = await app.request('/api/foods/barcode/3017620422003', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(response.status).toBe(200)
    const body = await response.json()
    console.log('Barcode lookup result:', JSON.stringify(body.result))
    expect(body.result).not.toBeNull()
    expect(body.result.source).toBe('OPEN_FOOD_FACTS')
  }, 20_000)

  test('E2: an unknown barcode returns a null result, not an error', async () => {
    const accessToken = await registerAndAuthenticate()
    const response = await app.request('/api/foods/barcode/00000000000000', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ result: null })
  }, 20_000)

  test('creates a favorite and lists it back for quick re-add (R13)', async () => {
    const accessToken = await registerAndAuthenticate()
    const favoriteInput = {
      name: 'Овсянка на воде',
      weightGrams: 200,
      calories: 150,
      proteinGrams: 5,
      fatGrams: 3,
      carbGrams: 27,
    }

    const createResponse = await app.request('/api/foods/favorites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(favoriteInput),
    })
    expect(createResponse.status).toBe(201)
    const createBody = await createResponse.json()
    expect(createBody.favorite.name).toBe(favoriteInput.name)

    const listResponse = await app.request('/api/foods/favorites', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const listBody = await listResponse.json()
    expect(listResponse.status).toBe(200)
    expect(listBody.favorites).toHaveLength(1)
    expect(listBody.favorites[0].name).toBe(favoriteInput.name)
  })
})
