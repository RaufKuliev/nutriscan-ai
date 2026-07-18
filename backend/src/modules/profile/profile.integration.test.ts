import { afterAll, beforeEach, describe, expect, test } from 'bun:test'

import { createApp } from '../../app'
import { createPrisma } from '../../db'
import type { AppEnv } from '../../env'

const databaseUrl = process.env.TEST_DATABASE_URL

const maybeDescribe = databaseUrl ? describe : describe.skip

maybeDescribe('profile API integration', () => {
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
    await prisma.profile.deleteMany()
    await prisma.authSession.deleteMany()
    await prisma.user.deleteMany()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  async function registerAndAuthenticate() {
    const email = `profile-test-${crypto.randomUUID()}@example.com`
    const response = await app.request('/api/auth/token/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'password123', displayName: 'Profile Tester' }),
    })
    const body = await response.json()
    return body.accessToken as string
  }

  test('returns null profile before one is created', async () => {
    const accessToken = await registerAndAuthenticate()
    const response = await app.request('/api/profile', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ profile: null })
  })

  test('creates a profile, computes the norm, and persists across reads', async () => {
    const accessToken = await registerAndAuthenticate()
    const upsertResponse = await app.request('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        gender: 'MALE',
        birthDate: '1996-06-15',
        heightCm: 180,
        weightKg: 80,
        activityLevel: 'MODERATE',
        goal: 'MAINTAIN',
      }),
    })
    expect(upsertResponse.status).toBe(200)
    const upsertBody = await upsertResponse.json()
    expect(upsertBody.profile.manualNormOverride).toBeNull()
    expect(upsertBody.profile.computedNorm).toBeGreaterThan(0)
    expect(upsertBody.profile.effectiveNorm).toBe(upsertBody.profile.computedNorm)

    const getResponse = await app.request('/api/profile', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const getBody = await getResponse.json()
    expect(getBody.profile.heightCm).toBe(180)
    expect(getBody.profile.computedNorm).toBe(upsertBody.profile.computedNorm)
  })

  test('manual override takes precedence over the computed norm and can be cleared', async () => {
    const accessToken = await registerAndAuthenticate()
    const create = await app.request('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        gender: 'FEMALE',
        birthDate: '1990-01-01',
        heightCm: 165,
        weightKg: 65,
        activityLevel: 'LIGHT',
        goal: 'LOSE',
      }),
    })
    const createBody = await create.json()
    const computedNorm = createBody.profile.computedNorm

    const overrideValue = computedNorm + 300
    const withOverride = await app.request('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        gender: 'FEMALE',
        birthDate: '1990-01-01',
        heightCm: 165,
        weightKg: 65,
        activityLevel: 'LIGHT',
        goal: 'LOSE',
        manualNormOverride: overrideValue,
      }),
    })
    const withOverrideBody = await withOverride.json()
    expect(withOverrideBody.profile.manualNormOverride).toBe(overrideValue)
    expect(withOverrideBody.profile.computedNorm).toBe(computedNorm)
    expect(withOverrideBody.profile.effectiveNorm).toBe(overrideValue)

    const cleared = await app.request('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        gender: 'FEMALE',
        birthDate: '1990-01-01',
        heightCm: 165,
        weightKg: 65,
        activityLevel: 'LIGHT',
        goal: 'LOSE',
        manualNormOverride: null,
      }),
    })
    const clearedBody = await cleared.json()
    expect(clearedBody.profile.manualNormOverride).toBeNull()
    expect(clearedBody.profile.effectiveNorm).toBe(computedNorm)
  })
})
