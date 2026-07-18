import ExcelJS from 'exceljs'
import { e2ePassword, expect, test, uniqueEmail } from '../helpers/test'

test('logs meals manually and exports them to .xlsx and .csv (R9)', async ({ page }) => {
  const email = uniqueEmail('export-e2e')
  const displayName = 'Export E2E User'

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
  await manualCard.getByRole('tab', { name: 'Вручную' }).click()
  await manualCard.getByLabel('Название').fill('Экспорт-тест блюдо')
  await manualCard.getByLabel('Вес (г)').fill('180')
  await manualCard.getByLabel('Калории').fill('240')
  await manualCard.getByLabel('Белки (г)').fill('9')
  await manualCard.getByLabel('Жиры (г)').fill('6')
  await manualCard.getByLabel('Углеводы (г)').fill('30')
  await manualCard.getByRole('button', { name: 'Сохранить в дневник' }).click()
  await expect(page.getByText('Дневник за сегодня')).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Экспорт-тест блюдо' })).toBeVisible()

  const exportCard = page.getByTestId('export-card')
  await expect(exportCard).toBeVisible()

  // xlsx download
  const xlsxDownloadPromise = page.waitForEvent('download')
  await exportCard.getByLabel('Формат').selectOption('xlsx')
  await exportCard.getByRole('button', { name: 'Скачать' }).click()
  const xlsxDownload = await xlsxDownloadPromise
  expect(xlsxDownload.suggestedFilename()).toMatch(/\.xlsx$/)
  const xlsxPath = await xlsxDownload.path()
  expect(xlsxPath).not.toBeNull()

  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.readFile(xlsxPath!)
  const sheet = workbook.getWorksheet('Meal entries')!
  expect(sheet.rowCount).toBeGreaterThanOrEqual(2) // header + at least the one seeded meal
  const xlsxRowValues = sheet.getRow(2).values as unknown[]
  console.log('Downloaded xlsx first data row:', JSON.stringify(xlsxRowValues))
  const xlsxHasMeal = Array.from({ length: sheet.rowCount - 1 }, (_, index) => sheet.getRow(index + 2)).some(
    (row) => row.getCell(1).value === 'Экспорт-тест блюдо',
  )
  expect(xlsxHasMeal).toBe(true)

  // csv download
  const csvDownloadPromise = page.waitForEvent('download')
  await exportCard.getByLabel('Формат').selectOption('csv')
  await exportCard.getByRole('button', { name: 'Скачать' }).click()
  const csvDownload = await csvDownloadPromise
  expect(csvDownload.suggestedFilename()).toMatch(/\.csv$/)
  const csvPath = await csvDownload.path()
  expect(csvPath).not.toBeNull()

  const csvWorkbook = new ExcelJS.Workbook()
  await csvWorkbook.csv.readFile(csvPath!)
  const csvSheet = csvWorkbook.worksheets[0]!
  console.log('Downloaded csv row count:', csvSheet.rowCount)
  expect(csvSheet.rowCount).toBeGreaterThanOrEqual(2)
  const csvHasMeal = Array.from({ length: csvSheet.rowCount - 1 }, (_, index) => csvSheet.getRow(index + 2)).some(
    (row) => row.getCell(1).value === 'Экспорт-тест блюдо',
  )
  expect(csvHasMeal).toBe(true)
})

test('an empty date range downloads a valid, header-only file instead of an error', async ({ page }) => {
  const email = uniqueEmail('export-empty-e2e')
  const displayName = 'Export Empty E2E User'

  await page.goto('/')
  await page.getByRole('tab', { name: 'Register' }).click()
  await page.getByLabel('Name').fill(displayName)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(e2ePassword)
  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page.getByRole('heading', { name: 'Session is active' })).toBeVisible()
  await page.getByRole('link', { name: 'Open app' }).click()
  await expect(page.getByRole('heading', { name: displayName })).toBeVisible()

  const exportCard = page.getByTestId('export-card')
  await exportCard.getByLabel('С').fill('2020-01-01')
  await exportCard.getByLabel('По').fill('2020-01-02')

  const downloadPromise = page.waitForEvent('download')
  await exportCard.getByRole('button', { name: 'Скачать' }).click()
  const download = await downloadPromise
  const path = await download.path()
  expect(path).not.toBeNull()

  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.readFile(path!)
  const sheet = workbook.getWorksheet('Meal entries')!
  expect(sheet.rowCount).toBe(1) // header only, no error
})
