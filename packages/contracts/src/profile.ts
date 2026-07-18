import { z } from 'zod'

export const profileGenderSchema = z.enum(['MALE', 'FEMALE'])
export const profileActivityLevelSchema = z.enum([
  'SEDENTARY',
  'LIGHT',
  'MODERATE',
  'ACTIVE',
  'VERY_ACTIVE',
])
export const profileGoalSchema = z.enum(['LOSE', 'MAINTAIN', 'GAIN'])

export const profileUpsertRequestSchema = z.object({
  gender: profileGenderSchema,
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD'),
  heightCm: z.number().positive().max(272),
  weightKg: z.number().positive().max(650),
  activityLevel: profileActivityLevelSchema,
  goal: profileGoalSchema,
  manualNormOverride: z.number().int().positive().max(10000).nullable().optional(),
})

export const profileDtoSchema = z.object({
  gender: profileGenderSchema,
  birthDate: z.string(),
  heightCm: z.number(),
  weightKg: z.number(),
  activityLevel: profileActivityLevelSchema,
  goal: profileGoalSchema,
  manualNormOverride: z.number().nullable(),
  computedNorm: z.number(),
  effectiveNorm: z.number(),
})

export const profileResponseSchema = z.object({
  profile: profileDtoSchema.nullable(),
})

export type ProfileGender = z.infer<typeof profileGenderSchema>
export type ProfileActivityLevel = z.infer<typeof profileActivityLevelSchema>
export type ProfileGoal = z.infer<typeof profileGoalSchema>
export type ProfileUpsertRequest = z.infer<typeof profileUpsertRequestSchema>
export type ProfileDto = z.infer<typeof profileDtoSchema>
export type ProfileResponse = z.infer<typeof profileResponseSchema>
