export type ProfileGender = 'MALE' | 'FEMALE'
export type ProfileActivityLevel = 'SEDENTARY' | 'LIGHT' | 'MODERATE' | 'ACTIVE' | 'VERY_ACTIVE'
export type ProfileGoal = 'LOSE' | 'MAINTAIN' | 'GAIN'

// Standard Mifflin-St Jeor activity multipliers (sedentary through very active).
const activityMultipliers: Record<ProfileActivityLevel, number> = {
  SEDENTARY: 1.2,
  LIGHT: 1.375,
  MODERATE: 1.55,
  ACTIVE: 1.725,
  VERY_ACTIVE: 1.9,
}

// A 500 kcal/day deficit or surplus is the standard rule-of-thumb for roughly
// 0.5kg/week of change; MAINTAIN applies no adjustment to TDEE.
const goalAdjustmentKcal: Record<ProfileGoal, number> = {
  LOSE: -500,
  MAINTAIN: 0,
  GAIN: 500,
}

export function ageFromBirthDate(birthDate: Date, now: Date): number {
  let age = now.getUTCFullYear() - birthDate.getUTCFullYear()
  const hasHadBirthdayThisYear =
    now.getUTCMonth() > birthDate.getUTCMonth() ||
    (now.getUTCMonth() === birthDate.getUTCMonth() && now.getUTCDate() >= birthDate.getUTCDate())

  if (!hasHadBirthdayThisYear) {
    age -= 1
  }

  return age
}

export function calculateBmr(input: {
  gender: ProfileGender
  weightKg: number
  heightCm: number
  age: number
}): number {
  const base = 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.age
  return input.gender === 'MALE' ? base + 5 : base - 161
}

export function calculateDailyCalorieNorm(input: {
  gender: ProfileGender
  weightKg: number
  heightCm: number
  age: number
  activityLevel: ProfileActivityLevel
  goal: ProfileGoal
}): number {
  const bmr = calculateBmr(input)
  const tdee = bmr * activityMultipliers[input.activityLevel]
  return Math.round(tdee + goalAdjustmentKcal[input.goal])
}
