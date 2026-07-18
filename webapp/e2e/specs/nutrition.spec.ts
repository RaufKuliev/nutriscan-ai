import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { e2ePassword, expect, test, uniqueEmail } from '../helpers/test'

const fixturePhotoPath = resolve(
  fileURLToPath(new URL('.', import.meta.url)),
  '../../../backend/src/modules/nutrition/__fixtures__/apple.jpg',
)

test('logs a meal from a photo, edits a value, and sees it in the diary (R1-R2)', async ({ page }) => {
  const email = uniqueEmail('nutrition-e2e')
  const displayName = 'Nutrition E2E User'

  await page.goto('/')
  await page.getByRole('tab', { name: 'Register' }).click()
  await page.getByLabel('Name').fill(displayName)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(e2ePassword)
  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page.getByRole('heading', { name: 'Session is active' })).toBeVisible()
  await page.getByRole('link', { name: 'Open app' }).click()
  await expect(page.getByRole('heading', { name: displayName })).toBeVisible()

  const startedAt = Date.now()
  await page.getByLabel('Сфотографировать еду').setInputFiles(fixturePhotoPath)

  await expect(page.getByText('Загрузка фото...')).toBeVisible()
  await expect(page.getByText(/Распознавание еды/)).toBeVisible()

  // Real OpenRouter recognition; give it real headroom above the 15s R4 budget.
  // Scoped to the photo card: ManualAddCard (Phase 5) has its own same-labeled weight field.
  const weightInputs = page.getByTestId('add-meal-card').getByLabel('Вес (г)')
  await expect(weightInputs.first()).toBeVisible({ timeout: 20_000 })
  const elapsedMs = Date.now() - startedAt

  const originalWeight = await weightInputs.first().inputValue()
  const editedWeight = String(Number(originalWeight) + 37)
  await weightInputs.first().fill(editedWeight)

  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()

  await expect(page.getByText('Дневник за сегодня')).toBeVisible()
  await expect(page.getByRole('cell', { name: editedWeight, exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: originalWeight, exact: true })).toHaveCount(0)

  // R8: logging the first meal of the day brings the streak to 1.
  await expect(page.getByTestId('streak')).toContainText('Стрик: 1 день')

  // R4: recognition round-trip (upload -> editable results shown) within 15s for the happy path.
  expect(elapsedMs).toBeLessThan(15_000)
})
