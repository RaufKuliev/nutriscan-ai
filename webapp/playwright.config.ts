import { existsSync, readFileSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { applyE2ePortEnv, resolveE2ePorts } from './e2e/ports'

const frontendRoot = fileURLToPath(new URL('.', import.meta.url))
const repositoryRoot = resolve(frontendRoot, '..')
const backendRoot = resolve(repositoryRoot, 'backend')

// Playwright's config (and the webServer spawn) may run with a different effective
// cwd than backend/, so Bun's automatic .env auto-load can't be relied on to reach
// backend/.env from here. Read it explicitly as the source of truth for local
// secrets (OPENROUTER_API_KEY, SPACES_*) the nutrition E2E flow needs.
function readBackendDotEnv(): Record<string, string> {
  const path = resolve(backendRoot, '.env')
  if (!existsSync(path)) return {}

  const values: Record<string, string> = {}
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
    if (!match) continue
    const [, key, rawValue] = match
    values[key] = rawValue.replace(/^["']|["']$/g, '')
  }
  return values
}

const backendDotEnv = readBackendDotEnv()

const portPlan = await resolveE2ePorts()
applyE2ePortEnv(portPlan)

const backendPort = portPlan.backendPort
const frontendPort = portPlan.webPort
const backendUrl = portPlan.backendUrl
const frontendUrl = portPlan.webUrl
const databaseUrl = portPlan.databaseUrl

function normalizeEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(
    Object.entries(env).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  )
}

const backendEnv = normalizeEnv({
  ...process.env,
  NODE_ENV: 'test',
  PORT: String(backendPort),
  DATABASE_URL: databaseUrl,
  JWT_SECRET:
    process.env.JWT_SECRET ?? 'web-e2e-secret-at-least-thirty-two-characters',
  CORS_ORIGINS: [frontendUrl, 'http://localhost:5173'].join(','),
  COOKIE_SECURE: 'false',
  // Local-dev fallbacks sourced from backend/.env (read explicitly above), since the
  // nutrition E2E flow needs real storage + vision recognition to be reachable.
  SPACES_REGION: process.env.SPACES_REGION ?? backendDotEnv.SPACES_REGION ?? 'us-east-1',
  SPACES_BUCKET: process.env.SPACES_BUCKET ?? backendDotEnv.SPACES_BUCKET ?? 'nutriscan-ai-dev',
  SPACES_ENDPOINT:
    process.env.SPACES_ENDPOINT ?? backendDotEnv.SPACES_ENDPOINT ?? 'http://localhost:59000',
  SPACES_FORCE_PATH_STYLE: process.env.SPACES_FORCE_PATH_STYLE ?? backendDotEnv.SPACES_FORCE_PATH_STYLE ?? 'true',
  SPACES_CDN_BASE_URL:
    process.env.SPACES_CDN_BASE_URL ??
    backendDotEnv.SPACES_CDN_BASE_URL ??
    'http://localhost:59000/nutriscan-ai-dev',
  SPACES_ACCESS_KEY_ID:
    process.env.SPACES_ACCESS_KEY_ID ?? backendDotEnv.SPACES_ACCESS_KEY_ID ?? 'nutriscan-minio',
  SPACES_SECRET_ACCESS_KEY:
    process.env.SPACES_SECRET_ACCESS_KEY ?? backendDotEnv.SPACES_SECRET_ACCESS_KEY ?? 'nutriscan-minio-secret',
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY ?? backendDotEnv.OPENROUTER_API_KEY ?? '',
  OPENROUTER_MODEL: process.env.OPENROUTER_MODEL ?? backendDotEnv.OPENROUTER_MODEL ?? '',
})

export default defineConfig({
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  testDir: './e2e/specs',
  outputDir: './e2e/.artifacts/test-results',
  timeout: 90_000,
  expect: {
    timeout: 15_000,
  },
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'e2e/.artifacts/report' }]],
  use: {
    baseURL: frontendUrl,
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      name: 'backend',
      command: 'bun run start',
      cwd: backendRoot,
      env: backendEnv,
      url: `${backendUrl}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      name: 'web',
      command: `bun run dev --host 127.0.0.1 --port ${frontendPort}`,
      cwd: frontendRoot,
      env: normalizeEnv({
        ...process.env,
        VITE_API_URL: backendUrl,
      }),
      url: frontendUrl,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
})
