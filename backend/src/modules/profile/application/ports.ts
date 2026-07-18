import type { ProfileActivityLevel, ProfileGender, ProfileGoal } from '../domain/mifflin-st-jeor'

export type ProfileRecord = {
  gender: ProfileGender
  birthDate: Date
  heightCm: number
  weightKg: number
  activityLevel: ProfileActivityLevel
  goal: ProfileGoal
  manualNormOverride: number | null
}

export type UpsertProfileInput = {
  userId: string
  gender: ProfileGender
  birthDate: Date
  heightCm: number
  weightKg: number
  activityLevel: ProfileActivityLevel
  goal: ProfileGoal
  manualNormOverride: number | null
}

export type ProfileRepository = {
  findProfile(userId: string): Promise<ProfileRecord | null>
  upsertProfile(input: UpsertProfileInput): Promise<ProfileRecord>
}

export type Clock = {
  now(): Date
}
