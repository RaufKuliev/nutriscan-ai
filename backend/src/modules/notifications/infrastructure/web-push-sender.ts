import webpush from 'web-push'
import type { PushSendError, PushSender, PushSubscriptionInput } from '../application/ports'

export function createWebPushSender(config: { publicKey: string; privateKey: string; subject: string }): PushSender {
  webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey)

  return {
    async send(subscription: PushSubscriptionInput, payload: string): Promise<void> {
      try {
        await webpush.sendNotification(
          { endpoint: subscription.endpoint, keys: subscription.keys },
          payload,
        )
      } catch (error) {
        const statusCode = (error as { statusCode?: number }).statusCode
        const isGone = statusCode === 404 || statusCode === 410
        const wrapped = new Error(
          error instanceof Error ? error.message : 'Push send failed',
        ) as PushSendError
        wrapped.isGone = isGone
        throw wrapped
      }
    },
  }
}
