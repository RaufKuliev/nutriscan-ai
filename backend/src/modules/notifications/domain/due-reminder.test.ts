import { describe, expect, test } from 'bun:test'
import { selectDueReminderTimes, type ReminderTimeRecord } from './due-reminder'

function reminder(overrides: Partial<ReminderTimeRecord> = {}): ReminderTimeRecord {
  return { id: 'reminder-1', userId: 'user-1', hour: 8, minute: 30, ...overrides }
}

describe('selectDueReminderTimes', () => {
  test('selects a reminder whose hour/minute exactly matches now (UTC)', () => {
    const now = new Date('2026-07-18T08:30:00.000Z')
    const result = selectDueReminderTimes([reminder()], new Set(), now)
    expect(result).toHaveLength(1)
    expect(result[0]!.id).toBe('reminder-1')
  })

  test('excludes reminders whose hour or minute does not match now', () => {
    const now = new Date('2026-07-18T08:31:00.000Z')
    const reminders = [
      reminder({ id: 'wrong-minute', hour: 8, minute: 30 }),
      reminder({ id: 'wrong-hour', hour: 9, minute: 31 }),
      reminder({ id: 'exact-match', hour: 8, minute: 31 }),
    ]
    const result = selectDueReminderTimes(reminders, new Set(), now)
    expect(result.map((r) => r.id)).toEqual(['exact-match'])
  })

  test('excludes a reminder already notified for today (no duplicate send for the same slot)', () => {
    const now = new Date('2026-07-18T08:30:00.000Z')
    const reminders = [reminder({ id: 'already-sent' }), reminder({ id: 'not-yet-sent' })]
    const result = selectDueReminderTimes(reminders, new Set(['already-sent']), now)
    expect(result.map((r) => r.id)).toEqual(['not-yet-sent'])
  })

  test('returns an empty list when no reminders are due', () => {
    const now = new Date('2026-07-18T12:00:00.000Z')
    const result = selectDueReminderTimes([reminder({ hour: 8, minute: 30 })], new Set(), now)
    expect(result).toEqual([])
  })

  test('matches multiple users configured for the same due slot', () => {
    const now = new Date('2026-07-18T08:30:00.000Z')
    const reminders = [
      reminder({ id: 'r1', userId: 'user-1' }),
      reminder({ id: 'r2', userId: 'user-2' }),
    ]
    const result = selectDueReminderTimes(reminders, new Set(), now)
    expect(result.map((r) => r.userId).sort()).toEqual(['user-1', 'user-2'])
  })
})
