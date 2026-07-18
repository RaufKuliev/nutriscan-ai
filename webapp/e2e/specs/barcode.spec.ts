import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { e2ePassword, expect, test, uniqueEmail } from '../helpers/test'

const fixturesDir = resolve(fileURLToPath(new URL('.', import.meta.url)), '../__fixtures__')
const knownBarcodePhoto = resolve(fixturesDir, 'barcode-nutella.png')
const unknownBarcodePhoto = resolve(fixturesDir, 'barcode-unknown.png')

// Automated coverage note: this exercises the real decode -> lookup -> save pipeline
// via ZXing's decodeFromImageUrl against a real, freshly-generated EAN-13 barcode
// image (bwip-js), rather than Playwright's fake-video-device flag. Generating a
// synthetic fake-camera video (.y4m/webm) needs video-encoding tooling this repo
// doesn't otherwise depend on; a static barcode image exercises the identical ZXing
// decode code path (BrowserMultiFormatReader) the live-camera path also uses, so the
// substitution covers the same decode->lookup->save logic end to end. Manual
// real-device verification: point a phone/webcam at a real product barcode, click
// "Сканировать камерой", grant camera access, and confirm the same lookup/draft/save
// flow completes — not automated here since it requires physical hardware.

test('scans a known barcode via photo upload and saves the result (R14)', async ({ page }) => {
  const email = uniqueEmail('barcode-e2e')
  const displayName = 'Barcode E2E User'

  await page.goto('/')
  await page.getByRole('tab', { name: 'Register' }).click()
  await page.getByLabel('Name').fill(displayName)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(e2ePassword)
  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page.getByRole('heading', { name: 'Session is active' })).toBeVisible()
  await page.getByRole('link', { name: 'Open app' }).click()
  await expect(page.getByRole('heading', { name: displayName })).toBeVisible()

  const scannerCard = page.getByTestId('barcode-scanner-card')
  await scannerCard.getByLabel('Загрузить фото штрихкода').setInputFiles(knownBarcodePhoto)

  await expect(scannerCard.getByLabel('Название')).toHaveValue('Nutella', { timeout: 15_000 })
  await expect(scannerCard.getByLabel('Вес (г)')).not.toHaveValue('')

  await scannerCard.getByRole('button', { name: 'Сохранить в дневник' }).click()

  await expect(page.getByText('Дневник за сегодня')).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Nutella' })).toBeVisible()
})

test('unknown barcode falls back to manual entry and caches it for the next scan (E2)', async ({ page }) => {
  const email = uniqueEmail('barcode-e2e-unknown')
  const displayName = 'Barcode Unknown E2E User'

  await page.goto('/')
  await page.getByRole('tab', { name: 'Register' }).click()
  await page.getByLabel('Name').fill(displayName)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(e2ePassword)
  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page.getByRole('heading', { name: 'Session is active' })).toBeVisible()
  await page.getByRole('link', { name: 'Open app' }).click()
  await expect(page.getByRole('heading', { name: displayName })).toBeVisible()

  const scannerCard = page.getByTestId('barcode-scanner-card')

  await scannerCard.getByLabel('Загрузить фото штрихкода').setInputFiles(unknownBarcodePhoto)
  await expect(scannerCard.getByText('Продукт не найден в базе Open Food Facts')).toBeVisible({ timeout: 15_000 })

  await scannerCard.getByLabel('Название').fill('Домашний хлеб')
  await scannerCard.getByLabel('Вес (г)').fill('50')
  await scannerCard.getByLabel('Калории').fill('130')
  await scannerCard.getByLabel('Белки (г)').fill('4')
  await scannerCard.getByLabel('Жиры (г)').fill('1')
  await scannerCard.getByLabel('Углеводы (г)').fill('25')
  await scannerCard.getByRole('button', { name: 'Сохранить в дневник' }).click()

  await expect(page.getByText('Дневник за сегодня')).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Домашний хлеб' })).toBeVisible()

  // Re-scan the same barcode: the cached entry should populate the draft
  // instantly, without a second /api/foods/barcode network request (E2).
  let barcodeRequestCount = 0
  page.on('request', (request) => {
    if (request.url().includes('/api/foods/barcode/')) barcodeRequestCount += 1
  })

  await scannerCard.getByLabel('Загрузить фото штрихкода').setInputFiles(unknownBarcodePhoto)
  await expect(scannerCard.getByLabel('Название')).toHaveValue('Домашний хлеб', { timeout: 15_000 })
  expect(barcodeRequestCount).toBe(0)
})

test('camera permission denial shows a clear error instead of a blank screen', async ({ page, context }) => {
  await context.clearPermissions()
  const email = uniqueEmail('barcode-e2e-nocam')
  const displayName = 'Barcode No Camera User'

  await page.goto('/')
  await page.getByRole('tab', { name: 'Register' }).click()
  await page.getByLabel('Name').fill(displayName)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(e2ePassword)
  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page.getByRole('heading', { name: 'Session is active' })).toBeVisible()
  await page.getByRole('link', { name: 'Open app' }).click()
  await expect(page.getByRole('heading', { name: displayName })).toBeVisible()

  // No camera device/permission is available in this headless CI browser context by
  // default (and permissions are explicitly cleared above), so clicking the camera
  // scan button exercises the real getUserMedia failure path.
  const scannerCard = page.getByTestId('barcode-scanner-card')
  await scannerCard.getByRole('button', { name: 'Сканировать камерой' }).click()
  await expect(scannerCard.getByRole('alert')).toBeVisible({ timeout: 10_000 })
  await expect(scannerCard.getByText('Камера недоступна')).toBeVisible()
})
