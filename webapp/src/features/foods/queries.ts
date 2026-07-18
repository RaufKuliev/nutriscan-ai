import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { FavoriteFoodInput } from '@nutriscan-ai/contracts'

import type { FoodsApi } from './api'

export const favoritesQueryKey = ['foods', 'favorites'] as const

export function useFoodSearchQuery({ api, query }: { api: FoodsApi; query: string }) {
  return useQuery({
    queryKey: ['foods', 'search', query],
    queryFn: () => api.search(query),
    enabled: query.trim().length > 0,
  })
}

export function useFavoritesQuery({ api }: { api: FoodsApi }) {
  return useQuery({
    queryKey: favoritesQueryKey,
    queryFn: () => api.listFavorites(),
  })
}

export function useCreateFavoriteMutation({ api }: { api: FoodsApi }) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: FavoriteFoodInput) => api.createFavorite(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: favoritesQueryKey })
    },
  })
}
