import ExcelJS from 'exceljs'
import type { ExportWriter, MealEntryRecord } from '../application/ports'

const EXPORT_COLUMNS = [
  { header: 'name', key: 'name', width: 30 },
  { header: 'time', key: 'time', width: 22 },
  { header: 'weight_g', key: 'weight_g', width: 12 },
  { header: 'calories', key: 'calories', width: 12 },
  { header: 'protein_g', key: 'protein_g', width: 12 },
  { header: 'fat_g', key: 'fat_g', width: 12 },
  { header: 'carb_g', key: 'carb_g', width: 12 },
] as const

type ExportRow = {
  name: string
  time: string
  weight_g: number
  calories: number
  protein_g: number
  fat_g: number
  carb_g: number
}

function toRows(entries: MealEntryRecord[]): ExportRow[] {
  const rows: ExportRow[] = []
  for (const entry of entries) {
    for (const item of entry.items) {
      rows.push({
        name: item.name,
        time: entry.loggedAt.toISOString(),
        weight_g: item.weightGrams,
        calories: item.calories,
        protein_g: item.proteinGrams,
        fat_g: item.fatGrams,
        carb_g: item.carbGrams,
      })
    }
  }
  return rows
}

function csvEscape(value: string | number): string {
  const str = String(value)
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function createExcelJsExportWriter(): ExportWriter {
  return {
    async toXlsx(entries: MealEntryRecord[]): Promise<Uint8Array<ArrayBuffer>> {
      const workbook = new ExcelJS.Workbook()
      const sheet = workbook.addWorksheet('Meal entries')
      sheet.columns = [...EXPORT_COLUMNS]
      for (const row of toRows(entries)) {
        sheet.addRow(row)
      }
      const buffer = await workbook.xlsx.writeBuffer()
      const bytes = new Uint8Array(buffer.byteLength)
      bytes.set(new Uint8Array(buffer as ArrayBufferLike))
      return bytes
    },

    toCsv(entries: MealEntryRecord[]): Uint8Array<ArrayBuffer> {
      const header = EXPORT_COLUMNS.map((column) => column.header).join(',')
      const lines = toRows(entries).map((row) =>
        EXPORT_COLUMNS.map((column) => csvEscape(row[column.key])).join(','),
      )
      const csv = [header, ...lines].join('\r\n') + '\r\n'
      return new TextEncoder().encode(csv)
    },
  }
}
