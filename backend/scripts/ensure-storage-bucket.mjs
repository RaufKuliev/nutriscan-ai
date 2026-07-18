// Creates the local MinIO bucket used for meal-photo storage if it doesn't exist yet.
// MinIO's data volume starts empty, so a fresh `docker compose up -d minio` has no
// bucket until this runs once. Safe to re-run; does nothing if the bucket exists.
// Only touches local S3-compatible dev storage — never run against production DO Spaces.
import { CreateBucketCommand, HeadBucketCommand, S3Client } from '@aws-sdk/client-s3'

const region = process.env.SPACES_REGION || 'us-east-1'
const bucket = process.env.SPACES_BUCKET || 'nutriscan-ai-dev'
const endpoint = process.env.SPACES_ENDPOINT || 'http://localhost:59000'
const accessKeyId = process.env.SPACES_ACCESS_KEY_ID || 'nutriscan-minio'
const secretAccessKey = process.env.SPACES_SECRET_ACCESS_KEY || 'nutriscan-minio-secret'

const s3 = new S3Client({
  endpoint,
  region,
  forcePathStyle: true,
  credentials: { accessKeyId, secretAccessKey },
})

try {
  await s3.send(new HeadBucketCommand({ Bucket: bucket }))
  console.log(`Bucket "${bucket}" already exists at ${endpoint}.`)
} catch {
  await s3.send(new CreateBucketCommand({ Bucket: bucket }))
  console.log(`Created bucket "${bucket}" at ${endpoint}.`)
}
