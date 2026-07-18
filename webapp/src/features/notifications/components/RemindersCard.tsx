import { useId, useState } from 'react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Typography } from '@/components/ui/typography'

import type { NotificationsApi } from '../api'
import { isPushSupported, urlBase64ToUint8Array } from '../push'
import { useCreateReminderTimeMutation, useDeleteReminderTimeMutation, useReminderTimesQuery } from '../queries'

type SubscribeStatus = 'idle' | 'subscribing' | 'subscribed' | 'unsupported' | 'denied' | 'error'

function pad(value: number) {
  return String(value).padStart(2, '0')
}

export function RemindersCard({ api }: { api: NotificationsApi }) {
  const hourId = useId()
  const minuteId = useId()

  const reminderTimesQuery = useReminderTimesQuery({ api })
  const createMutation = useCreateReminderTimeMutation({ api })
  const deleteMutation = useDeleteReminderTimeMutation({ api })

  const [hour, setHour] = useState('8')
  const [minute, setMinute] = useState('0')
  const [subscribeStatus, setSubscribeStatus] = useState<SubscribeStatus>('idle')
  const [subscribeError, setSubscribeError] = useState<string | null>(null)

  async function handleEnableNotifications() {
    if (!isPushSupported()) {
      setSubscribeStatus('unsupported')
      return
    }

    setSubscribeStatus('subscribing')
    setSubscribeError(null)
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setSubscribeStatus('denied')
        return
      }

      const { publicKey } = await api.getVapidPublicKey()
      if (!publicKey) {
        setSubscribeStatus('error')
        setSubscribeError('Push-уведомления временно недоступны на сервере')
        return
      }

      const registration = await navigator.serviceWorker.register('/sw.js')
      await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      })
      const json = subscription.toJSON()
      if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) {
        throw new Error('Браузер вернул неполную push-подписку')
      }

      await api.subscribe({ endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } })
      setSubscribeStatus('subscribed')
    } catch (caughtError) {
      setSubscribeStatus('error')
      setSubscribeError(caughtError instanceof Error ? caughtError.message : 'Не удалось подключить уведомления')
    }
  }

  function handleAddReminderTime() {
    const hourNumber = Number(hour)
    const minuteNumber = Number(minute)
    if (!Number.isInteger(hourNumber) || hourNumber < 0 || hourNumber > 23) return
    if (!Number.isInteger(minuteNumber) || minuteNumber < 0 || minuteNumber > 59) return
    createMutation.mutate({ hour: hourNumber, minute: minuteNumber })
  }

  const reminderTimes = reminderTimesQuery.data?.reminderTimes ?? []

  return (
    <Card data-testid="reminders-card">
      <CardHeader>
        <CardTitle>Напоминания</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleEnableNotifications()}
            disabled={subscribeStatus === 'subscribing'}
          >
            {subscribeStatus === 'subscribed' ? 'Уведомления включены' : 'Включить уведомления'}
          </Button>
          {subscribeStatus === 'subscribed' && <Badge variant="outline">Активно</Badge>}
        </div>

        {subscribeStatus === 'unsupported' && (
          <Alert role="alert">
            <AlertTitle>Браузер не поддерживает push-уведомления</AlertTitle>
          </Alert>
        )}
        {subscribeStatus === 'denied' && (
          <Alert role="alert">
            <AlertTitle>Разрешение на уведомления не получено</AlertTitle>
            <AlertDescription>
              Включите уведомления для этого сайта в настройках браузера, чтобы получать напоминания.
            </AlertDescription>
          </Alert>
        )}
        {subscribeStatus === 'error' && subscribeError && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Не удалось включить уведомления</AlertTitle>
            <AlertDescription>{subscribeError}</AlertDescription>
          </Alert>
        )}

        <FieldGroup className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field>
            <FieldLabel htmlFor={hourId}>Час (0-23)</FieldLabel>
            <Input id={hourId} type="number" min={0} max={23} value={hour} onChange={(event) => setHour(event.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor={minuteId}>Минута (0-59)</FieldLabel>
            <Input
              id={minuteId}
              type="number"
              min={0}
              max={59}
              value={minute}
              onChange={(event) => setMinute(event.target.value)}
            />
          </Field>
          <Button type="button" className="self-end" onClick={handleAddReminderTime}>
            Добавить время
          </Button>
        </FieldGroup>

        {reminderTimes.length === 0 ? (
          <Typography variant="bodySm" tone="muted">
            Время напоминаний ещё не настроено.
          </Typography>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {reminderTimes.map((reminderTime) => (
              <li key={reminderTime.id}>
                <Badge variant="outline" className="gap-2">
                  {pad(reminderTime.hour)}:{pad(reminderTime.minute)}
                  <button
                    type="button"
                    aria-label={`Удалить время ${pad(reminderTime.hour)}:${pad(reminderTime.minute)}`}
                    onClick={() => deleteMutation.mutate(reminderTime.id)}
                    className="cursor-pointer"
                  >
                    <Typography asChild variant="bodySm">
                      <span>×</span>
                    </Typography>
                  </button>
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
