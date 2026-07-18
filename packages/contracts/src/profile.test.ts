import { describe, expect, test } from 'bun:test'

import { profileDtoSchema, profileResponseSchema, profileUpsertRequestSchema } from './index'

const validUpsert = {
  gender: 'MALE' as const,
  birthDate: '1996-06-15',
  heightCm: 180,
  weightKg: 80,
  activityLevel: 'MODERATE' as const,
  goal: 'MAINTAIN' as const,
}

describe('profile contracts', () => {
  test('validates a profile upsert request', () => {
    expect(profileUpsertRequestSchema.parse(validUpsert)).toEqual(validUpsert)
    expect(
      profileUpsertRequestSchema.parse({ ...validUpsert, manualNormOverride: 2200 }),
    ).toEqual({ ...validUpsert, manualNormOverride: 2200 })

    expect(() => profileUpsertRequestSchema.parse({ ...validUpsert, gender: 'OTHER' })).toThrow()
    expect(() => profileUpsertRequestSchema.parse({ ...validUpsert, birthDate: '15-06-1996' })).toThrow()
    expect(() => profileUpsertRequestSchema.parse({ ...validUpsert, heightCm: -1 })).toThrow()
  })

  test('validates a profile DTO with computed vs effective norm', () => {
    const dto = {
      ...validUpsert,
      manualNormOverride: null,
      computedNorm: 2600,
      effectiveNorm: 2600,
    }
    expect(profileDtoSchema.parse(dto)).toEqual(dto)
    expect(profileResponseSchema.parse({ profile: dto })).toEqual({ profile: dto })
    expect(profileResponseSchema.parse({ profile: null })).toEqual({ profile: null })
  })
})
