import { e2ePassword, expect, test, uniqueEmail } from '../helpers/test'

test('searches, edits, saves to favorites, and quick-adds from favorites (R11-R13)', async ({ page }) => {
  const email = uniqueEmail('foods-e2e')
  const displayName = 'Foods E2E User'

  await page.goto('/')
  await page.getByRole('tab', { name: 'Register' }).click()
  await page.getByLabel('Name').fill(displayName)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(e2ePassword)
  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page.getByRole('heading', { name: 'Session is active' })).toBeVisible()
  await page.getByRole('link', { name: 'Open app' }).click()
  await expect(page.getByRole('heading', { name: displayName })).toBeVisible()

  const manualCard = page.getByTestId('manual-add-card')
  await manualCard.getByRole('tab', { name: 'Поиск' }).click()
  await manualCard.getByLabel('Поиск продукта').fill('banana')

  const firstResult = manualCard.getByRole('button', { name: /ккал \/ 100г/ }).first()
  await expect(firstResult).toBeVisible({ timeout: 10_000 })
  await firstResult.click()

  // Selecting a suggestion pre-fills the draft form, still editable.
  await expect(manualCard.getByLabel('Название')).not.toHaveValue('')
  await expect(manualCard.getByLabel('Вес (г)')).not.toHaveValue('')
  await manualCard.getByLabel('Вес (г)').fill('120')

  await manualCard.getByRole('button', { name: 'Сохранить и в избранное' }).click()

  await expect(page.getByText('Дневник за сегодня')).toBeVisible()
  await expect(page.getByRole('cell', { name: '120', exact: true })).toBeVisible()

  await manualCard.getByRole('tab', { name: 'Избранное' }).click()
  await expect(manualCard.getByRole('button', { name: 'Добавить' })).toBeVisible()
  await manualCard.getByRole('button', { name: 'Добавить' }).click()

  // Quick-add from favorites creates a second diary entry without re-searching.
  await expect(page.getByRole('cell', { name: '120', exact: true })).toHaveCount(2)
})

test('manual entry works when nothing matches the search (E-fallback)', async ({ page }) => {
  const email = uniqueEmail('foods-manual-e2e')
  const displayName = 'Foods Manual E2E User'

  await page.goto('/')
  await page.getByRole('tab', { name: 'Register' }).click()
  await page.getByLabel('Name').fill(displayName)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(e2ePassword)
  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page.getByRole('heading', { name: 'Session is active' })).toBeVisible()
  await page.getByRole('link', { name: 'Open app' }).click()
  await expect(page.getByRole('heading', { name: displayName })).toBeVisible()

  const manualCard = page.getByTestId('manual-add-card')
  await manualCard.getByRole('tab', { name: 'Поиск' }).click()
  await manualCard.getByLabel('Поиск продукта').fill('zzzznonexistentfoodxyz123')
  await expect(manualCard.getByText('Ничего не найдено')).toBeVisible({ timeout: 10_000 })

  await manualCard.getByRole('tab', { name: 'Вручную' }).click()
  await manualCard.getByLabel('Название').fill('Домашний суп')
  await manualCard.getByLabel('Вес (г)').fill('300')
  await manualCard.getByLabel('Калории').fill('220')
  await manualCard.getByLabel('Белки (г)').fill('12')
  await manualCard.getByLabel('Жиры (г)').fill('8')
  await manualCard.getByLabel('Углеводы (г)').fill('25')
  await manualCard.getByRole('button', { name: 'Сохранить в дневник' }).click()

  await expect(page.getByText('Дневник за сегодня')).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Домашний суп' })).toBeVisible()
})
