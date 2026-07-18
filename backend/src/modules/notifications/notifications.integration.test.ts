import { afterAll, beforeEach, describe, expect, test } from 'bun:test'

import { createApp } from '../../app'
import { createPrisma } from '../../db'
import type { AppEnv } from '../../env'
import { runCronTask } from '../../cron'

const databaseUrl = process.env.TEST_DATABASE_URL

const maybeDescribe = databaseUrl ? describe : describe.skip

maybeDescribe('notifications API integration (R10)', () => {
  const baseEnv: AppEnv = {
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
  const app = createApp({ env: baseEnv, prisma })

  beforeEach(async () => {
    await prisma.reminderSendLog.deleteMany()
    await prisma.reminderTime.deleteMany()
    await prisma.pushSubscription.deleteMany()
    await prisma.authSession.deleteMany()
    await prisma.user.deleteMany()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  async function registerAndAuthenticate(emailPrefix: string) {
    const email = `${emailPrefix}-${crypto.randomUUID()}@example.com`
    const response = await app.request('/api/auth/token/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'password123', displayName: 'Notifications Tester' }),
    })
    const body = await response.json()
    return { accessToken: body.accessToken as string, userId: body.user.id as string }
  }

  test('a subscription is stored server-side tied to the account', async () => {
    const { accessToken, userId } = await registerAndAuthenticate('notif-subscribe')

    const response = await app.request('/api/notifications/push-subscriptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        endpoint: 'https://push.example.com/sub-1',
        keys: { p256dh: 'p256dh-value', auth: 'auth-value' },
      }),
    })
    expect(response.status).toBe(201)

    const stored = await prisma.pushSubscription.findUnique({ where: { endpoint: 'https://push.example.com/sub-1' } })
    expect(stored?.userId).toBe(userId)
    expect(stored?.p256dh).toBe('p256dh-value')
  })

  test('reminder times can be added, listed, and removed, and persist across requests (reload)', async () => {
    const { accessToken } = await registerAndAuthenticate('notif-reminders')

    const createResponse = await app.request('/api/notifications/reminder-times', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ hour: 8, minute: 30 }),
    })
    expect(createResponse.status).toBe(201)
    const created = await createResponse.json()

    const secondCreateResponse = await app.request('/api/notifications/reminder-times', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ hour: 20, minute: 0 }),
    })
    expect(secondCreateResponse.status).toBe(201)

    // Simulates a page reload: a fresh GET must still see both configured times.
    const listResponse = await app.request('/api/notifications/reminder-times', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(listResponse.status).toBe(200)
    const listBody = await listResponse.json()
    expect(listBody.reminderTimes).toHaveLength(2)
    expect(listBody.reminderTimes.map((r: { hour: number; minute: number }) => `${r.hour}:${r.minute}`).sort()).toEqual(
      ['20:0', '8:30'].sort(),
    )

    const deleteResponse = await app.request(`/api/notifications/reminder-times/${created.reminderTime.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(deleteResponse.status).toBe(204)

    const afterDeleteResponse = await app.request('/api/notifications/reminder-times', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const afterDeleteBody = await afterDeleteResponse.json()
    expect(afterDeleteBody.reminderTimes).toHaveLength(1)
  })

  test('R10: notifications:push:send-due sends to a due subscriber once, then skips on a second consecutive run for the same slot', async () => {
    const { accessToken, userId } = await registerAndAuthenticate('notif-cron')

    await app.request('/api/notifications/push-subscriptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        endpoint: 'https://push.example.com/cron-sub',
        keys: { p256dh: 'p256dh-value', auth: 'auth-value' },
      }),
    })

    const now = new Date()
    await prisma.reminderTime.create({
      data: { userId, hour: now.getUTCHours(), minute: now.getUTCMinutes() },
    })

    // No VAPID_* env configured here -> the cron task must skip gracefully (dueCount 0)
    // rather than throw, exercising the "leave blank until configured" convention.
    const runtime = { env: baseEnv, prisma, close: async () => undefined }
    await runCronTask('notifications:push:send-due', runtime, now)

    const sendLogsAfterFirstRun = await prisma.reminderSendLog.findMany()
    expect(sendLogsAfterFirstRun).toHaveLength(0) // skipped: no push sender configured

    // Configure VAPID so the task actually attempts to select+send, using a fake
    // in-memory-backed env; the endpoint is fake so the send itself will fail at the
    // network layer, but the due-selection and no-duplicate-send-for-the-slot logic
    // (this test's real target) work the same regardless of delivery outcome.
    // A throwaway VAPID keypair generated solely for this test fixture (shape-valid so
    // web-push's own validation passes) — not the real deployed pair in backend/.env.
    const envWithVapid: AppEnv = {
      ...baseEnv,
      VAPID_PUBLIC_KEY: 'BKQiJoKs_rhVfklBBpVJWR5q8dAQK6QDviZwGXzibqe5itUB4Q-xpdxoMiKx2A_tul03jn1w8qg_p_pzqCZrlds',
      VAPID_PRIVATE_KEY: 'xP4-Jo2Cb78K--JidbPRRm0Dxgs5jAIFuKrH79BP3yo',
      VAPID_SUBJECT: 'mailto:test@example.com',
    }
    const runtimeWithVapid = { env: envWithVapid, prisma, close: async () => undefined }

    await runCronTask('notifications:push:send-due', runtimeWithVapid, now)
    const sendLogsAfterSecondRun = await prisma.reminderSendLog.findMany()
    expect(sendLogsAfterSecondRun).toHaveLength(1) // recorded as notified for today's slot

    // Running again immediately for the same "now" must not create a second log row
    // (i.e. must not re-select/re-attempt the same slot twice in one day).
    await runCronTask('notifications:push:send-due', runtimeWithVapid, now)
    const sendLogsAfterThirdRun = await prisma.reminderSendLog.findMany()
    expect(sendLogsAfterThirdRun).toHaveLength(1)
  })
})
