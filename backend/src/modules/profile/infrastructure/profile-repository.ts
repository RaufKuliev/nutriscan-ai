import type { DbClient } from '../../../db'
import type { ProfileRecord, ProfileRepository, UpsertProfileInput } from '../application/ports'

export function createPrismaProfileRepository(db: DbClient): ProfileRepository {
  return {
    async findProfile(userId: string): Promise<ProfileRecord | null> {
      const record = await db.profile.findUnique({ where: { userId } })
      return record ? toProfileRecord(record) : null
    },

    async upsertProfile(input: UpsertProfileInput): Promise<ProfileRecord> {
      const record = await db.profile.upsert({
        where: { userId: input.userId },
        create: {
          userId: input.userId,
          gender: input.gender,
          birthDate: input.birthDate,
          heightCm: input.heightCm,
          weightKg: input.weightKg,
          activityLevel: input.activityLevel,
          goal: input.goal,
          manualNormOverride: input.manualNormOverride,
        },
        update: {
          gender: input.gender,
          birthDate: input.birthDate,
          heightCm: input.heightCm,
          weightKg: input.weightKg,
          activityLevel: input.activityLevel,
          goal: input.goal,
          manualNormOverride: input.manualNormOverride,
        },
      })
      return toProfileRecord(record)
    },
  }
}

type PrismaProfile = {
  gender: ProfileRecord['gender']
  birthDate: Date
  heightCm: number
  weightKg: number
  activityLevel: ProfileRecord['activityLevel']
  goal: ProfileRecord['goal']
  manualNormOverride: number | null
}

function toProfileRecord(record: PrismaProfile): ProfileRecord {
  return {
    gender: record.gender,
    birthDate: record.birthDate,
    heightCm: record.heightCm,
    weightKg: record.weightKg,
    activityLevel: record.activityLevel,
    goal: record.goal,
    manualNormOverride: record.manualNormOverride,
  }
}
