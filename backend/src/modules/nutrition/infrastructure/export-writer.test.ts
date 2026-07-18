import { describe, expect, test } from 'bun:test'
import ExcelJS from 'exceljs'
import type { MealEntryRecord } from '../application/ports'
import { createExcelJsExportWriter } from './export-writer'

function makeEntry(overrides: Partial<MealEntryRecord> = {}): MealEntryRecord {
  return {
    id: crypto.randomUUID(),
    source: 'MANUAL',
    photoObjectKey: null,
    loggedAt: new Date('2026-07-10T08:30:00.000Z'),
    createdAt: new Date('2026-07-10T08:30:00.000Z'),
    items: [
      {
        id: crypto.randomUUID(),
        name: 'Овсянка, с молоком', // deliberately has a comma to exercise CSV quoting
        weightGrams: 250,
        calories: 320,
        proteinGrams: 12,
        fatGrams: 8,
        carbGrams: 45,
        aiSuggestion: null,
      },
    ],
    ...overrides,
  }
}

// Minimal RFC-4180 CSV parser (quoted-field aware) used only to verify our own
// writer's output round-trips through a compliant CSV reader.
function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let i = 0
  while (i < text.length) {
    const char = text[i]
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 2
          continue
        }
        inQuotes = false
        i += 1
        continue
      }
      field += char
      i += 1
      continue
    }
    if (char === '"') {
      inQuotes = true
      i += 1
      continue
    }
    if (char === ',') {
      row.push(field)
      field = ''
      i += 1
      continue
    }
    if (char === '\r' && text[i + 1] === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      i += 2
      continue
    }
    field += char
    i += 1
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

describe('createExcelJsExportWriter', () => {
  const writer = createExcelJsExportWriter()

  test('xlsx round-trips through ExcelJS own reader with matching row/columns', async () => {
    const entries = [makeEntry(), makeEntry({ items: [{ ...makeEntry().items[0], name: 'Банан', weightGrams: 120 }] })]
    const bytes = await writer.toXlsx(entries)

    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(Buffer.from(bytes) as any)
    const sheet = workbook.getWorksheet('Meal entries')!

    expect(sheet.rowCount).toBe(3) // header + 2 rows
    expect(sheet.getRow(1).values).toEqual([
      undefined,
      'name',
      'time',
      'weight_g',
      'calories',
      'protein_g',
      'fat_g',
      'carb_g',
    ])
    // A reloaded worksheet doesn't retain ExcelJS's in-memory column "key" metadata
    // (it isn't part of the xlsx file format), so cells must be addressed by their
    // 1-based column index (name=1, weight_g=3) rather than by key after a reload.
    expect(sheet.getRow(2).getCell(1).value).toBe('Овсянка, с молоком')
    expect(sheet.getRow(2).getCell(3).value).toBe(250)
    expect(sheet.getRow(3).getCell(1).value).toBe('Банан')
    expect(sheet.getRow(3).getCell(3).value).toBe(120)
  })

  test('csv round-trips through an RFC-4180 parser with matching row/columns (quoted comma preserved)', () => {
    const entries = [makeEntry()]
    const bytes = writer.toCsv(entries)
    const text = new TextDecoder().decode(bytes)

    const rows = parseCsv(text)
    expect(rows[0]).toEqual(['name', 'time', 'weight_g', 'calories', 'protein_g', 'fat_g', 'carb_g'])
    expect(rows[1][0]).toBe('Овсянка, с молоком')
    expect(rows[1][2]).toBe('250')
    expect(rows[1][3]).toBe('320')
  })

  test('empty entry list produces a header-only, valid file for both formats', async () => {
    const xlsxBytes = await writer.toXlsx([])
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(Buffer.from(xlsxBytes) as any)
    const sheet = workbook.getWorksheet('Meal entries')!
    expect(sheet.rowCount).toBe(1)

    const csvBytes = writer.toCsv([])
    const rows = parseCsv(new TextDecoder().decode(csvBytes))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toEqual(['name', 'time', 'weight_g', 'calories', 'protein_g', 'fat_g', 'carb_g'])
  })

  test('a large range (90 days, one entry per day) is not truncated', async () => {
    const entries = Array.from({ length: 90 }, (_, index) =>
      makeEntry({
        id: crypto.randomUUID(),
        loggedAt: new Date(Date.UTC(2026, 0, 1 + index, 8, 0, 0)),
      }),
    )

    const xlsxBytes = await writer.toXlsx(entries)
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(Buffer.from(xlsxBytes) as any)
    expect(workbook.getWorksheet('Meal entries')!.rowCount).toBe(91)

    const csvRows = parseCsv(new TextDecoder().decode(writer.toCsv(entries)))
    expect(csvRows).toHaveLength(91)
  })
})
