export class RecognitionFailedError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause })
  }
}
