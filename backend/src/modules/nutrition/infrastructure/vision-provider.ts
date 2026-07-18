import { foodItemSchema, type FoodItem } from '@nutriscan-ai/contracts'
import { z } from 'zod'

import { RecognitionFailedError } from '../domain/errors'
import type { VisionProvider } from '../application/ports'

export type OpenRouterVisionConfig = {
  apiKey: string
  model: string
  baseUrl?: string
  maxAttempts?: number
  retryDelayMs?: number
  timeoutMs?: number
}

const recognitionResponseSchema = z.object({
  items: z.array(foodItemSchema),
})

const systemPrompt = `You are a nutrition estimation assistant. Identify every distinct food item visible in the photo of a meal.
For each item, estimate: name (in Russian), portion weight in grams, calories (kcal), protein (g), fat (g), and carbohydrates (g).
Respond with strict JSON only, matching this exact shape and nothing else:
{"items": [{"name": string, "weightGrams": number, "calories": number, "proteinGrams": number, "fatGrams": number, "carbGrams": number}]}
If no food is visible in the photo, respond with {"items": []}. Do not include any text outside the JSON object.`

export function createOpenRouterVisionProvider(config: OpenRouterVisionConfig): VisionProvider {
  const baseUrl = config.baseUrl ?? 'https://openrouter.ai/api/v1'
  const maxAttempts = config.maxAttempts ?? 3
  const retryDelayMs = config.retryDelayMs ?? 1_000
  const timeoutMs = config.timeoutMs ?? 20_000

  return {
    async recognizeFood({ imageBytes, contentType }): Promise<FoodItem[]> {
      let lastError: unknown

      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          return await requestRecognition({ baseUrl, config, contentType, imageBytes, timeoutMs })
        } catch (error) {
          lastError = error

          if (attempt < maxAttempts) {
            await sleep(retryDelayMs * attempt)
          }
        }
      }

      throw new RecognitionFailedError(
        `OpenRouter vision recognition failed after ${maxAttempts} attempts`,
        lastError,
      )
    },
  }
}

async function requestRecognition({
  baseUrl,
  config,
  contentType,
  imageBytes,
  timeoutMs,
}: {
  baseUrl: string
  config: OpenRouterVisionConfig
  contentType: string
  imageBytes: Uint8Array
  timeoutMs: number
}): Promise<FoodItem[]> {
  const dataUrl = `data:${contentType};base64,${Buffer.from(imageBytes).toString('base64')}`
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Identify the food in this photo and estimate its nutrition.' },
              { type: 'image_url', image_url: { url: dataUrl } },
            ],
          },
        ],
      }),
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new Error(`OpenRouter request failed with status ${response.status}: ${await response.text()}`)
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const content = payload.choices?.[0]?.message?.content

    if (!content) {
      throw new Error('OpenRouter response did not include message content')
    }

    const parsed = recognitionResponseSchema.parse(JSON.parse(content))
    return parsed.items
  } finally {
    clearTimeout(timeout)
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
