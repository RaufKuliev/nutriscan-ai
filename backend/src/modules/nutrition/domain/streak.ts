const dayMs = 24 * 60 * 60 * 1000

// Streaks are computed on UTC calendar days. The backend has no reliable concept
// of a user's local timezone (the profile doesn't capture one), so UTC is the
// simplest, most consistent policy for a server-side pure function — documented
// here as a deliberate simplification rather than an oversight.
function utcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

/**
 * Counts the consecutive run of UTC calendar days with at least one logged meal,
 * ending at today or yesterday (a streak isn't considered broken until a full day
 * passes with nothing logged — the same grace every habit-streak product gives,
 * since "today" isn't over yet). Any gap day resets the streak to 0.
 */
export function calculateStreak(loggedAtTimestamps: Date[], now: Date): number {
  if (loggedAtTimestamps.length === 0) return 0

  const loggedDayKeys = new Set(loggedAtTimestamps.map(utcDayKey))
  const today = startOfUtcDay(now)
  const yesterday = new Date(today.getTime() - dayMs)

  let cursor: Date
  if (loggedDayKeys.has(utcDayKey(today))) {
    cursor = today
  } else if (loggedDayKeys.has(utcDayKey(yesterday))) {
    cursor = yesterday
  } else {
    return 0
  }

  let streak = 0
  while (loggedDayKeys.has(utcDayKey(cursor))) {
    streak += 1
    cursor = new Date(cursor.getTime() - dayMs)
  }

  return streak
}
