export type ReminderTimeRecord = {
  id: string
  userId: string
  hour: number
  minute: number
}

// Pure selection: a reminder is due when its configured hour/minute exactly matches
// "now" (UTC, minute granularity — the cron task is expected to run every minute),
// and it hasn't already been notified for today's date (see ReminderSendLog).
export function selectDueReminderTimes(
  reminderTimes: ReminderTimeRecord[],
  alreadyNotifiedReminderTimeIds: ReadonlySet<string>,
  now: Date,
): ReminderTimeRecord[] {
  const currentHour = now.getUTCHours()
  const currentMinute = now.getUTCMinutes()

  return reminderTimes.filter(
    (reminderTime) =>
      reminderTime.hour === currentHour &&
      reminderTime.minute === currentMinute &&
      !alreadyNotifiedReminderTimeIds.has(reminderTime.id),
  )
}
