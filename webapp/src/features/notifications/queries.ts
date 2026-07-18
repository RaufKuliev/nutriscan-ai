import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ReminderTimeCreateRequest } from '@nutriscan-ai/contracts'

import type { NotificationsApi } from './api'

export const reminderTimesQueryKey = ['notifications', 'reminder-times'] as const

export function useReminderTimesQuery({ api, enabled = true }: { api: NotificationsApi; enabled?: boolean }) {
  return useQuery({
    queryKey: reminderTimesQueryKey,
    queryFn: () => api.listReminderTimes(),
    enabled,
  })
}

export function useCreateReminderTimeMutation({ api }: { api: NotificationsApi }) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ReminderTimeCreateRequest) => api.createReminderTime(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reminderTimesQueryKey })
    },
  })
}

export function useDeleteReminderTimeMutation({ api }: { api: NotificationsApi }) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteReminderTime(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reminderTimesQueryKey })
    },
  })
}
