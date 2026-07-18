import {
  profileResponseSchema,
  profileUpsertRequestSchema,
  type ProfileResponse,
  type ProfileUpsertRequest,
} from '@nutriscan-ai/contracts'
import type { AuthenticatedTransport } from '@/platform/api'

export class ProfileApi {
  private readonly transport: AuthenticatedTransport

  constructor(transport: AuthenticatedTransport) {
    this.transport = transport
  }

  getProfile(): Promise<ProfileResponse> {
    return this.transport.request('/api/profile', profileResponseSchema)
  }

  upsertProfile(input: ProfileUpsertRequest): Promise<ProfileResponse> {
    const payload = profileUpsertRequestSchema.parse(input)
    return this.transport.request('/api/profile', profileResponseSchema, {
      method: 'PUT',
      body: payload,
    })
  }
}
