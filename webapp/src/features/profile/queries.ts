import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ProfileUpsertRequest } from '@nutriscan-ai/contracts'

import type { ProfileApi } from './api'

export const profileQueryKey = ['profile'] as const

export function useProfileQuery({ api, enabled = true }: { api: ProfileApi; enabled?: boolean }) {
  return useQuery({
    queryKey: profileQueryKey,
    queryFn: () => api.getProfile(),
    enabled,
  })
}

export function useUpsertProfileMutation({ api }: { api: ProfileApi }) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ProfileUpsertRequest) => api.upsertProfile(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: profileQueryKey })
    },
  })
}
