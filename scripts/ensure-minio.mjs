// Starts (or reuses) a single shared local MinIO instance for meal-photo storage.
//
// Unlike postgres_test, MinIO isn't namespaced per test run/checkout: object keys are
// already unique per upload, so there's no need for per-run isolation, and giving it a
// stable compose project name means dev (`bun run dev:backend`), backend integration
// tests, and webapp E2E can all safely call this without port conflicts or one flow's
// `docker compose down -v` wiping another flow's bucket.
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repositoryRoot = resolve(fileURLToPath(new URL('.', import.meta.url)), '..')
const composeProjectName = 'nutriscan-ai-storage'
const composeArgs = ['compose', '-p', composeProjectName]

function run(command, args) {
  const result = spawnSync(command, args, { cwd: repositoryRoot, stdio: 'inherit' })
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

async function waitForMinio() {
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    const result = spawnSync('docker', [...composeArgs, 'exec', '-T', 'minio', 'mc', 'ready', 'local'], {
      cwd: repositoryRoot,
      stdio: 'ignore',
    })
    if (result.status === 0) return
    await new Promise((resolveWait) => setTimeout(resolveWait, 1_000))
  }
  process.stderr.write('Timed out waiting for the shared MinIO service\n')
  process.exit(1)
}

run('docker', [...composeArgs, 'up', '-d', 'minio'])
await waitForMinio()
