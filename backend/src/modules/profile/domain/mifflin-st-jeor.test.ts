import { describe, expect, test } from 'bun:test'

import {
  ageFromBirthDate,
  calculateBmr,
  calculateDailyCalorieNorm,
  type ProfileActivityLevel,
  type ProfileGender,
  type ProfileGoal,
} from './mifflin-st-jeor'

// Independent reference implementation of the standard Mifflin-St Jeor formula and
// its well-known activity multipliers/goal adjustments, so this test isn't just
// checking the production code against itself.
const referenceActivityMultipliers: Record<ProfileActivityLevel, number> = {
  SEDENTARY: 1.2,
  LIGHT: 1.375,
  MODERATE: 1.55,
  ACTIVE: 1.725,
  VERY_ACTIVE: 1.9,
}
const referenceGoalAdjustment: Record<ProfileGoal, number> = {
  LOSE: -500,
  MAINTAIN: 0,
  GAIN: 500,
}

function referenceBmr(gender: ProfileGender, weightKg: number, heightCm: number, age: number) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age
  return gender === 'MALE' ? base + 5 : base - 161
}

function referenceNorm(
  gender: ProfileGender,
  weightKg: number,
  heightCm: number,
  age: number,
  activityLevel: ProfileActivityLevel,
  goal: ProfileGoal,
) {
  const bmr = referenceBmr(gender, weightKg, heightCm, age)
  return Math.round(bmr * referenceActivityMultipliers[activityLevel] + referenceGoalAdjustment[goal])
}

const activityLevels: ProfileActivityLevel[] = ['SEDENTARY', 'LIGHT', 'MODERATE', 'ACTIVE', 'VERY_ACTIVE']
const goals: ProfileGoal[] = ['LOSE', 'MAINTAIN', 'GAIN']

describe('Mifflin-St Jeor BMR', () => {
  test('male formula adds 5', () => {
    expect(calculateBmr({ gender: 'MALE', weightKg: 80, heightCm: 180, age: 30 })).toBe(1780)
  })

  test('female formula subtracts 161', () => {
    expect(calculateBmr({ gender: 'FEMALE', weightKg: 65, heightCm: 165, age: 25 })).toBeCloseTo(1395.25, 5)
  })
})

describe('calculateDailyCalorieNorm', () => {
  const profiles: Array<{ gender: ProfileGender; weightKg: number; heightCm: number; age: number }> = [
    { gender: 'MALE', weightKg: 80, heightCm: 180, age: 30 },
    { gender: 'FEMALE', weightKg: 65, heightCm: 165, age: 25 },
  ]

  for (const profile of profiles) {
    for (const activityLevel of activityLevels) {
      for (const goal of goals) {
        test(`${profile.gender} / ${activityLevel} / ${goal} matches the reference formula`, () => {
          const expected = referenceNorm(
            profile.gender,
            profile.weightKg,
            profile.heightCm,
            profile.age,
            activityLevel,
            goal,
          )
          const actual = calculateDailyCalorieNorm({ ...profile, activityLevel, goal })
          expect(actual).toBe(expected)
        })
      }
    }
  }

  test('lose < maintain < gain for the same profile and activity level', () => {
    const base = { gender: 'MALE' as const, weightKg: 80, heightCm: 180, age: 30, activityLevel: 'MODERATE' as const }
    const lose = calculateDailyCalorieNorm({ ...base, goal: 'LOSE' })
    const maintain = calculateDailyCalorieNorm({ ...base, goal: 'MAINTAIN' })
    const gain = calculateDailyCalorieNorm({ ...base, goal: 'GAIN' })

    expect(lose).toBeLessThan(maintain)
    expect(maintain).toBeLessThan(gain)
  })
})

describe('ageFromBirthDate', () => {
  test('computes age before this year\'s birthday has occurred', () => {
    const birthDate = new Date(Date.UTC(2000, 11, 31)) // Dec 31
    const now = new Date(Date.UTC(2026, 0, 15)) // Jan 15 the following year, before the birthday
    expect(ageFromBirthDate(birthDate, now)).toBe(25)
  })

  test('computes age on or after this year\'s birthday', () => {
    const birthDate = new Date(Date.UTC(2000, 5, 1)) // June 1
    const now = new Date(Date.UTC(2026, 5, 1)) // exactly the birthday
    expect(ageFromBirthDate(birthDate, now)).toBe(26)
  })
})
