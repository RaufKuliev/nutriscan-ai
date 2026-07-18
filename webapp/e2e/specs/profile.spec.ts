import { e2ePassword, expect, test, uniqueEmail } from '../helpers/test'

test('creates a profile, computes the norm, and respects a manual override (R5-R7)', async ({ page }) => {
  const email = uniqueEmail('profile-e2e')
  const displayName = 'Profile E2E User'

  await page.goto('/')
  await page.getByRole('tab', { name: 'Register' }).click()
  await page.getByLabel('Name').fill(displayName)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(e2ePassword)
  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page.getByRole('heading', { name: 'Session is active' })).toBeVisible()
  await page.getByRole('link', { name: 'Open app' }).click()
  await expect(page.getByRole('heading', { name: displayName })).toBeVisible()

  await page.getByLabel('Пол').selectOption('MALE')
  await page.getByLabel('Дата рождения').fill('1996-06-15')
  await page.getByLabel('Рост (см)').fill('180')
  await page.getByLabel('Вес (кг)').fill('80')
  await page.getByLabel('Уровень активности').selectOption('MODERATE')
  await page.getByLabel('Цель').selectOption('MAINTAIN')
  await page.getByRole('button', { name: 'Сохранить профиль' }).click()

  await expect(page.getByText(/Расчётная норма: \d+ ккал\/день/)).toBeVisible()
  const effectiveNormLocator = page.getByTestId('effective-norm')
  await expect(effectiveNormLocator).toBeVisible()
  const computedText = await effectiveNormLocator.innerText()
  const computedNorm = Number(computedText.match(/(\d+)/)?.[1])
  expect(computedNorm).toBeGreaterThan(0)

  // Dashboard should now show a daily norm instead of the "fill in your profile" prompt.
  await expect(page.getByText(/За день: \d+ \/ \d+ ккал/)).toBeVisible()

  const overrideValue = computedNorm + 300
  await page.getByLabel(/Ручная норма/).fill(String(overrideValue))
  await page.getByRole('button', { name: 'Сохранить профиль' }).click()

  await expect(page.getByTestId('effective-norm')).toContainText(`${overrideValue} ккал/день`)
  await expect(page.getByText(`За день: 0 / ${overrideValue} ккал`)).toBeVisible()

  await page.reload()
  await expect(page.getByTestId('effective-norm')).toContainText(`${overrideValue} ккал/день`)
  await expect(page.getByLabel('Рост (см)')).toHaveValue('180')
})
