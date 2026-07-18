import { describe, expect, test } from 'bun:test'

import { calculateStreak } from './streak'

const day = (isoDate: string) => new Date(`${isoDate}T12:00:00.000Z`)

describe('calculateStreak', () => {
  test('returns 0 with no logged meals', () => {
    expect(calculateStreak([], day('2026-07-18'))).toBe(0)
  })

  test('counts 1 for a single day logged today', () => {
    expect(calculateStreak([day('2026-07-18')], day('2026-07-18'))).toBe(1)
  })

  test('increments by 1 for each additional consecutive day with a logged meal', () => {
    const timestamps = [day('2026-07-16'), day('2026-07-17'), day('2026-07-18')]
    expect(calculateStreak(timestamps, day('2026-07-18'))).toBe(3)
  })

  test('multiple meals on the same day count once, not once per meal', () => {
    const timestamps = [
      new Date('2026-07-18T08:00:00.000Z'),
      new Date('2026-07-18T13:00:00.000Z'),
      new Date('2026-07-18T20:00:00.000Z'),
    ]
    expect(calculateStreak(timestamps, day('2026-07-18'))).toBe(1)
  })

  test('a gap day resets the streak to 0 when neither today nor yesterday has an entry', () => {
    const timestamps = [day('2026-07-10'), day('2026-07-11')]
    expect(calculateStreak(timestamps, day('2026-07-18'))).toBe(0)
  })

  test('a still-active streak is not broken by "today" alone having no entry yet (grace)', () => {
    const timestamps = [day('2026-07-16'), day('2026-07-17')]
    // "now" is on 2026-07-18 but nothing logged yet today; yesterday (07-17) anchors the streak.
    expect(calculateStreak(timestamps, day('2026-07-18'))).toBe(2)
  })

  test('a genuine gap (2+ days since last entry) reports a broken streak even via the grace path', () => {
    const timestamps = [day('2026-07-15')]
    expect(calculateStreak(timestamps, day('2026-07-18'))).toBe(0)
  })

  test('timezone/day-boundary: 23:59 and 00:01 the next day count as two different days', () => {
    const timestamps = [new Date('2026-07-17T23:59:00.000Z'), new Date('2026-07-18T00:01:00.000Z')]
    expect(calculateStreak(timestamps, day('2026-07-18'))).toBe(2)
  })

  test('an out-of-order timestamp list still computes correctly', () => {
    const timestamps = [day('2026-07-18'), day('2026-07-16'), day('2026-07-17')]
    expect(calculateStreak(timestamps, day('2026-07-18'))).toBe(3)
  })
})
