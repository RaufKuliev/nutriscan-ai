import { e2ePassword, expect, test, uniqueEmail } from '../helpers/test'

test('configures reminder times, and they persist across reload (R10)', async ({ page }) => {
  const email = uniqueEmail('reminders-e2e')
  const displayName = 'Reminders E2E User'

  await page.goto('/')
  await page.getByRole('tab', { name: 'Register' }).click()
  await page.getByLabel('Name').fill(displayName)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(e2ePassword)
  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page.getByRole('heading', { name: 'Session is active' })).toBeVisible()
  await page.getByRole('link', { name: 'Open app' }).click()
  await expect(page.getByRole('heading', { name: displayName })).toBeVisible()

  const remindersCard = page.getByTestId('reminders-card')
  await expect(remindersCard).toBeVisible()
  await expect(remindersCard.getByText('Время напоминаний ещё не настроено.')).toBeVisible()

  await remindersCard.getByLabel('Час (0-23)').fill('8')
  await remindersCard.getByLabel('Минута (0-59)').fill('30')
  await remindersCard.getByRole('button', { name: 'Добавить время' }).click()
  await expect(remindersCard.getByText('08:30')).toBeVisible()

  await remindersCard.getByLabel('Час (0-23)').fill('20')
  await remindersCard.getByLabel('Минута (0-59)').fill('0')
  await remindersCard.getByRole('button', { name: 'Добавить время' }).click()
  await expect(remindersCard.getByText('20:00')).toBeVisible()

  await page.reload()
  const remindersCardAfterReload = page.getByTestId('reminders-card')
  await expect(remindersCardAfterReload.getByText('08:30')).toBeVisible()
  await expect(remindersCardAfterReload.getByText('20:00')).toBeVisible()

  await remindersCardAfterReload.getByRole('button', { name: 'Удалить время 08:30' }).click()
  await expect(remindersCardAfterReload.getByText('08:30')).toHaveCount(0)
  await expect(remindersCardAfterReload.getByText('20:00')).toBeVisible()
})
