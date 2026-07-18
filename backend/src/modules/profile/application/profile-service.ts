import { ageFromBirthDate, calculateDailyCalorieNorm } from '../domain/mifflin-st-jeor'
import type { Clock, ProfileRecord, ProfileRepository, UpsertProfileInput } from './ports'

export type ProfileDtoResult = {
  gender: ProfileRecord['gender']
  birthDate: Date
  heightCm: number
  weightKg: number
  activityLevel: ProfileRecord['activityLevel']
  goal: ProfileRecord['goal']
  manualNormOverride: number | null
  computedNorm: number
  effectiveNorm: number
}

export class ProfileService {
  constructor(
    private readonly repository: ProfileRepository,
    private readonly clock: Clock,
  ) {}

  async getProfile(userId: string): Promise<ProfileDtoResult | null> {
    const record = await this.repository.findProfile(userId)
    return record ? this.toDto(record) : null
  }

  async upsertProfile(input: UpsertProfileInput): Promise<ProfileDtoResult> {
    const record = await this.repository.upsertProfile(input)
    return this.toDto(record)
  }

  private toDto(record: ProfileRecord): ProfileDtoResult {
    const computedNorm = calculateDailyCalorieNorm({
      gender: record.gender,
      weightKg: record.weightKg,
      heightCm: record.heightCm,
      age: ageFromBirthDate(record.birthDate, this.clock.now()),
      activityLevel: record.activityLevel,
      goal: record.goal,
    })

    return {
      ...record,
      computedNorm,
      effectiveNorm: record.manualNormOverride ?? computedNorm,
    }
  }
}
