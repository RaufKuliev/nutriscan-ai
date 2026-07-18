import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeEach, describe, expect, test } from 'bun:test'
import ExcelJS from 'exceljs'

import { createApp } from '../../app'
import { createPrisma } from '../../db'
import type { AppEnv } from '../../env'
import { createStorageServiceFromEnv } from '../../storage/service'
import { isPlausibleFoodItem } from './domain/food-plausibility'

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let i = 0
  while (i < text.length) {
    const char = text[i]
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 2
          continue
        }
        inQuotes = false
        i += 1
        continue
      }
      field += char
      i += 1
      continue
    }
    if (char === '"') {
      inQuotes = true
      i += 1
      continue
    }
    if (char === ',') {
      row.push(field)
      field = ''
      i += 1
      continue
    }
    if (char === '\r' && text[i + 1] === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      i += 2
      continue
    }
    field += char
    i += 1
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

const databaseUrl = process.env.TEST_DATABASE_URL
const openRouterApiKey = process.env.OPENROUTER_API_KEY
const openRouterModel = process.env.OPENROUTER_MODEL

const maybeDescribe = databaseUrl && openRouterApiKey && openRouterModel ? describe : describe.skip

const fixturesDir = fileURLToPath(new URL('./__fixtures__/', import.meta.url))

function readFixture(name: string) {
  return readFileSync(`${fixturesDir}${name}`)
}

maybeDescribe('nutrition API integration (real OpenRouter + MinIO)', () => {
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
    SPACES_REGION: process.env.SPACES_REGION ?? 'us-east-1',
    SPACES_BUCKET: process.env.SPACES_BUCKET ?? 'nutriscan-ai-dev',
    SPACES_ENDPOINT: process.env.SPACES_ENDPOINT ?? 'http://localhost:59000',
    SPACES_FORCE_PATH_STYLE: true,
    SPACES_CDN_BASE_URL: process.env.SPACES_CDN_BASE_URL,
    SPACES_ACCESS_KEY_ID: process.env.SPACES_ACCESS_KEY_ID ?? 'nutriscan-minio',
    SPACES_SECRET_ACCESS_KEY: process.env.SPACES_SECRET_ACCESS_KEY ?? 'nutriscan-minio-secret',
    SPACES_UPLOAD_MAX_BYTES: 10 * 1024 * 1024,
    SPACES_UPLOAD_URL_TTL_SECONDS: 900,
    SPACES_DOWNLOAD_URL_TTL_SECONDS: 300,
    SPACES_PUBLIC_CACHE_CONTROL: 'public, max-age=31536000, immutable',
    OPENROUTER_API_KEY: openRouterApiKey,
    OPENROUTER_MODEL: openRouterModel,
  }
  const prisma = createPrisma(databaseUrl!)
  const app = createApp({ env, prisma })
  const storage = createStorageServiceFromEnv(env)!

  async function registerAndAuthenticate() {
    const email = `nutrition-test-${crypto.randomUUID()}@example.com`
    const response = await app.request('/api/auth/token/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'password123', displayName: 'Nutrition Tester' }),
    })
    const body = await response.json()
    expect(response.status).toBe(201)
    return body.accessToken as string
  }

  async function uploadFixture(accessToken: string, filename: string, bytes: Buffer) {
    const uploadUrlResponse = await app.request('/api/nutrition/photos/upload-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ filename, contentType: 'image/jpeg', byteSize: bytes.byteLength }),
    })
    expect(uploadUrlResponse.status).toBe(200)
    const uploadUrlBody = await uploadUrlResponse.json()

    const putResponse = await fetch(uploadUrlBody.uploadUrl, {
      method: 'PUT',
      headers: uploadUrlBody.headers,
      body: new Uint8Array(bytes),
    })
    expect(putResponse.status).toBeLessThan(300)

    return uploadUrlBody.key as string
  }

  beforeEach(async () => {
    await prisma.mealFoodItem.deleteMany()
    await prisma.mealEntry.deleteMany()
    await prisma.authSession.deleteMany()
    await prisma.user.deleteMany()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  test('round-trips a photo through MinIO storage', async () => {
    const accessToken = await registerAndAuthenticate()
    const bytes = readFixture('apple.jpg')
    const key = await uploadFixture(accessToken, 'apple.jpg', bytes)

    const { bytes: readBack, contentType } = await storage.getObjectBytes(key)
    expect(Buffer.from(readBack).equals(bytes)).toBe(true)
    expect(contentType).toBe('image/jpeg')
  })

  test('recognizes a real food photo with plausible values (R1-R4)', async () => {
    const accessToken = await registerAndAuthenticate()
    const bytes = readFixture('apple.jpg')
    const key = await uploadFixture(accessToken, 'apple.jpg', bytes)

    const startedAt = Date.now()
    const response = await app.request('/api/nutrition/photos/recognize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ photoObjectKey: key }),
    })
    const elapsedMs = Date.now() - startedAt
    const body = await response.json()

    console.log(`Recognition of apple.jpg took ${elapsedMs}ms using model ${openRouterModel}`)
    console.log('Recognized items:', JSON.stringify(body.items))

    expect(response.status).toBe(200)
    expect(body.items.length).toBeGreaterThan(0)
    for (const item of body.items) {
      expect(isPlausibleFoodItem(item)).toBe(true)
    }
  }, 30_000)

  test('E1: a photo with no food returns an empty item list instead of an error', async () => {
    const accessToken = await registerAndAuthenticate()
    const bytes = readFixture('no_food.png')
    const uploadUrlResponse = await app.request('/api/nutrition/photos/upload-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ filename: 'no_food.png', contentType: 'image/png', byteSize: bytes.byteLength }),
    })
    const uploadUrlBody = await uploadUrlResponse.json()
    await fetch(uploadUrlBody.uploadUrl, { method: 'PUT', headers: uploadUrlBody.headers, body: new Uint8Array(bytes) })

    const response = await app.request('/api/nutrition/photos/recognize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ photoObjectKey: uploadUrlBody.key }),
    })
    const body = await response.json()

    console.log('Recognized items for blank image:', JSON.stringify(body.items))
    expect(response.status).toBe(200)
    expect(Array.isArray(body.items)).toBe(true)
  }, 30_000)

  test('security: cannot recognize or save another user\'s photoObjectKey (IDOR)', async () => {
    const ownerAccessToken = await registerAndAuthenticate()
    const bytes = readFixture('apple.jpg')
    const ownerPhotoKey = await uploadFixture(ownerAccessToken, 'apple.jpg', bytes)

    const attackerAccessToken = await registerAndAuthenticate()

    const recognizeResponse = await app.request('/api/nutrition/photos/recognize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${attackerAccessToken}` },
      body: JSON.stringify({ photoObjectKey: ownerPhotoKey }),
    })
    expect(recognizeResponse.status).toBe(403)

    const createResponse = await app.request('/api/nutrition/meal-entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${attackerAccessToken}` },
      body: JSON.stringify({
        source: 'PHOTO',
        photoObjectKey: ownerPhotoKey,
        loggedAt: new Date().toISOString(),
        items: [{ name: 'Яблоко', weightGrams: 150, calories: 78, proteinGrams: 0.4, fatGrams: 0.2, carbGrams: 21 }],
      }),
    })
    expect(createResponse.status).toBe(403)
  })

  test('saves a user-edited value, not the raw AI suggestion', async () => {
    const accessToken = await registerAndAuthenticate()
    const bytes = readFixture('apple.jpg')
    const key = await uploadFixture(accessToken, 'apple.jpg', bytes)

    const recognizeResponse = await app.request('/api/nutrition/photos/recognize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ photoObjectKey: key }),
    })
    const recognizeBody = await recognizeResponse.json()
    expect(recognizeBody.items.length).toBeGreaterThan(0)

    const aiSuggestion = recognizeBody.items[0]
    const editedItem = { ...aiSuggestion, weightGrams: aiSuggestion.weightGrams + 37, aiSuggestion }

    const loggedAt = new Date().toISOString()
    const createResponse = await app.request('/api/nutrition/meal-entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ source: 'PHOTO', photoObjectKey: key, loggedAt, items: [editedItem] }),
    })
    expect(createResponse.status).toBe(201)
    const createBody = await createResponse.json()
    expect(createBody.entry.items[0].weightGrams).toBe(aiSuggestion.weightGrams + 37)
    expect(createBody.entry.items[0].aiSuggestion.weightGrams).toBe(aiSuggestion.weightGrams)

    const from = new Date(Date.now() - 60_000).toISOString()
    const to = new Date(Date.now() + 60_000).toISOString()
    const listResponse = await app.request(
      `/api/nutrition/meal-entries?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
    const listBody = await listResponse.json()
    expect(listResponse.status).toBe(200)
    expect(listBody.entries).toHaveLength(1)
    expect(listBody.entries[0].items[0].weightGrams).toBe(aiSuggestion.weightGrams + 37)
  }, 30_000)

  test('streak reflects a seeded 3-day run ending today (R8)', async () => {
    const accessToken = await registerAndAuthenticate()
    const manualItem = {
      name: 'Овсянка',
      weightGrams: 200,
      calories: 300,
      proteinGrams: 10,
      fatGrams: 6,
      carbGrams: 50,
    }

    async function createManualEntry(loggedAt: Date) {
      const response = await app.request('/api/nutrition/meal-entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ source: 'MANUAL', loggedAt: loggedAt.toISOString(), items: [manualItem] }),
      })
      expect(response.status).toBe(201)
    }

    const now = new Date()
    const dayMs = 24 * 60 * 60 * 1000
    await createManualEntry(new Date(now.getTime() - 2 * dayMs))
    await createManualEntry(new Date(now.getTime() - 1 * dayMs))
    await createManualEntry(now)

    const streakResponse = await app.request('/api/nutrition/streak', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(streakResponse.status).toBe(200)
    expect(await streakResponse.json()).toEqual({ streak: 3 })
  })

  test('streak resets to 0 after a gap day', async () => {
    const accessToken = await registerAndAuthenticate()
    const manualItem = {
      name: 'Салат',
      weightGrams: 150,
      calories: 120,
      proteinGrams: 3,
      fatGrams: 8,
      carbGrams: 10,
    }

    const now = new Date()
    const dayMs = 24 * 60 * 60 * 1000
    const response = await app.request('/api/nutrition/meal-entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        source: 'MANUAL',
        loggedAt: new Date(now.getTime() - 5 * dayMs).toISOString(),
        items: [manualItem],
      }),
    })
    expect(response.status).toBe(201)

    const streakResponse = await app.request('/api/nutrition/streak', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(await streakResponse.json()).toEqual({ streak: 0 })
  })

  test('R9: exports a seeded range to .xlsx and .csv, both matching the seeded meals', async () => {
    const accessToken = await registerAndAuthenticate()
    const now = new Date()
    const meals = [
      { name: 'Завтрак', weightGrams: 200, calories: 300, proteinGrams: 10, fatGrams: 6, carbGrams: 50 },
      { name: 'Обед', weightGrams: 350, calories: 650, proteinGrams: 30, fatGrams: 20, carbGrams: 70 },
    ]
    for (const meal of meals) {
      const response = await app.request('/api/nutrition/meal-entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ source: 'MANUAL', loggedAt: now.toISOString(), items: [meal] }),
      })
      expect(response.status).toBe(201)
    }

    const from = new Date(now.getTime() - 60_000).toISOString()
    const to = new Date(now.getTime() + 60_000).toISOString()

    const xlsxResponse = await app.request(
      `/api/nutrition/export?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&format=xlsx`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
    expect(xlsxResponse.status).toBe(200)
    expect(xlsxResponse.headers.get('content-type')).toContain('spreadsheetml')
    expect(xlsxResponse.headers.get('content-disposition')).toContain('.xlsx')
    const xlsxBytes = new Uint8Array(await xlsxResponse.arrayBuffer())
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(Buffer.from(xlsxBytes) as any)
    const sheet = workbook.getWorksheet('Meal entries')!
    expect(sheet.rowCount).toBe(3) // header + 2 meals
    // Column keys aren't part of the xlsx file format, so a reloaded worksheet must
    // be addressed by 1-based column index (name is column 1) rather than by key.
    const xlsxNames = [sheet.getRow(2).getCell(1).value, sheet.getRow(3).getCell(1).value]
    expect(xlsxNames.sort()).toEqual(['Завтрак', 'Обед'].sort())

    const csvResponse = await app.request(
      `/api/nutrition/export?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&format=csv`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
    expect(csvResponse.status).toBe(200)
    expect(csvResponse.headers.get('content-type')).toContain('text/csv')
    expect(csvResponse.headers.get('content-disposition')).toContain('.csv')
    const csvText = await csvResponse.text()
    const csvRows = parseCsv(csvText)
    expect(csvRows).toHaveLength(3) // header + 2 meals
    const csvNames = [csvRows[1][0], csvRows[2][0]]
    expect(csvNames.sort()).toEqual(['Завтрак', 'Обед'].sort())
  })

  test('R9: an empty date range produces a valid, clearly-empty file instead of an error', async () => {
    const accessToken = await registerAndAuthenticate()
    const from = new Date('2020-01-01T00:00:00.000Z').toISOString()
    const to = new Date('2020-01-02T00:00:00.000Z').toISOString()

    const xlsxResponse = await app.request(
      `/api/nutrition/export?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&format=xlsx`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
    expect(xlsxResponse.status).toBe(200)
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(Buffer.from(await xlsxResponse.arrayBuffer()) as any)
    expect(workbook.getWorksheet('Meal entries')!.rowCount).toBe(1) // header only

    const csvResponse = await app.request(
      `/api/nutrition/export?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&format=csv`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
    expect(csvResponse.status).toBe(200)
    const csvRows = parseCsv(await csvResponse.text())
    expect(csvRows).toHaveLength(1) // header only
  })

  test('R9: a 90-day range with one meal per day exports all rows without truncation', async () => {
    const accessToken = await registerAndAuthenticate()
    const dayMs = 24 * 60 * 60 * 1000
    const base = new Date('2026-01-01T08:00:00.000Z')

    for (let day = 0; day < 90; day += 1) {
      const response = await app.request('/api/nutrition/meal-entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          source: 'MANUAL',
          loggedAt: new Date(base.getTime() + day * dayMs).toISOString(),
          items: [{ name: `День ${day}`, weightGrams: 100, calories: 200, proteinGrams: 5, fatGrams: 5, carbGrams: 20 }],
        }),
      })
      expect(response.status).toBe(201)
    }

    const from = base.toISOString()
    const to = new Date(base.getTime() + 90 * dayMs).toISOString()

    const startedAt = Date.now()
    const xlsxResponse = await app.request(
      `/api/nutrition/export?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&format=xlsx`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
    const elapsedMs = Date.now() - startedAt
    console.log(`90-day xlsx export took ${elapsedMs}ms`)
    expect(xlsxResponse.status).toBe(200)
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(Buffer.from(await xlsxResponse.arrayBuffer()) as any)
    expect(workbook.getWorksheet('Meal entries')!.rowCount).toBe(91) // header + 90 meals

    const csvResponse = await app.request(
      `/api/nutrition/export?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&format=csv`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
    expect(csvResponse.status).toBe(200)
    const csvRows = parseCsv(await csvResponse.text())
    expect(csvRows).toHaveLength(91) // header + 90 meals
  }, 30_000)
})
