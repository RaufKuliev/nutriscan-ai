import { afterEach, describe, expect, test } from 'bun:test'

import { RecognitionFailedError } from '../domain/errors'
import { createOpenRouterVisionProvider } from './vision-provider'

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
})

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status })
}

describe('OpenRouter vision provider', () => {
  test('parses a successful recognition response into food items', async () => {
    let requestBody: unknown

    globalThis.fetch = (async (_url: string, init?: RequestInit) => {
      requestBody = JSON.parse(init?.body as string)
      return jsonResponse({
        choices: [
          {
            message: {
              content: JSON.stringify({
                items: [
                  { name: 'Rice', weightGrams: 150, calories: 195, proteinGrams: 4, fatGrams: 0.4, carbGrams: 42 },
                ],
              }),
            },
          },
        ],
      })
    }) as unknown as typeof fetch

    const provider = createOpenRouterVisionProvider({ apiKey: 'test-key', model: 'test/model' })
    const items = await provider.recognizeFood({
      imageBytes: new Uint8Array([1, 2, 3]),
      contentType: 'image/jpeg',
    })

    expect(items).toEqual([
      { name: 'Rice', weightGrams: 150, calories: 195, proteinGrams: 4, fatGrams: 0.4, carbGrams: 42 },
    ])
    expect((requestBody as { model: string }).model).toBe('test/model')
  })

  test('returns an empty item list when no food is detected (E1)', async () => {
    globalThis.fetch = (async () =>
      jsonResponse({
        choices: [{ message: { content: JSON.stringify({ items: [] }) } }],
      })) as unknown as typeof fetch

    const provider = createOpenRouterVisionProvider({ apiKey: 'test-key', model: 'test/model' })
    const items = await provider.recognizeFood({
      imageBytes: new Uint8Array([1, 2, 3]),
      contentType: 'image/jpeg',
    })

    expect(items).toEqual([])
  })

  test('retries up to 3 times on failure then throws a typed error (E3)', async () => {
    let attempts = 0

    globalThis.fetch = (async () => {
      attempts += 1
      return new Response('server error', { status: 500 })
    }) as unknown as typeof fetch

    const provider = createOpenRouterVisionProvider({
      apiKey: 'test-key',
      model: 'test/model',
      retryDelayMs: 1,
    })

    await expect(
      provider.recognizeFood({ imageBytes: new Uint8Array([1, 2, 3]), contentType: 'image/jpeg' }),
    ).rejects.toBeInstanceOf(RecognitionFailedError)
    expect(attempts).toBe(3)
  })

  test('recovers if a later attempt succeeds after earlier failures', async () => {
    let attempts = 0

    globalThis.fetch = (async () => {
      attempts += 1
      if (attempts < 2) {
        return new Response('server error', { status: 500 })
      }
      return jsonResponse({
        choices: [
          {
            message: {
              content: JSON.stringify({
                items: [
                  { name: 'Apple', weightGrams: 180, calories: 94, proteinGrams: 0.5, fatGrams: 0.3, carbGrams: 25 },
                ],
              }),
            },
          },
        ],
      })
    }) as unknown as typeof fetch

    const provider = createOpenRouterVisionProvider({
      apiKey: 'test-key',
      model: 'test/model',
      retryDelayMs: 1,
    })

    const items = await provider.recognizeFood({
      imageBytes: new Uint8Array([1, 2, 3]),
      contentType: 'image/jpeg',
    })

    expect(attempts).toBe(2)
    expect(items).toHaveLength(1)
  })
})
