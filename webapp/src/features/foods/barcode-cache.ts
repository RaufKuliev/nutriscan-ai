const cacheKeyPrefix = 'nutriscan:barcode-cache:'

export type CachedBarcodeFood = {
  name: string
  weightGrams: number
  calories: number
  proteinGrams: number
  fatGrams: number
  carbGrams: number
}

// E2: when Open Food Facts has no match for a scanned barcode, the user's manual
// entry is cached here so a repeat scan of the same barcode reuses it without a
// network call. localStorage is sufficient for this — it's a small, per-browser,
// non-sensitive convenience cache, not a source of truth (the meal entry itself
// is the durable record once saved).
export function getCachedBarcodeFood(barcode: string): CachedBarcodeFood | null {
  const raw = localStorage.getItem(cacheKeyPrefix + barcode)
  if (!raw) return null

  try {
    return JSON.parse(raw) as CachedBarcodeFood
  } catch {
    return null
  }
}

export function setCachedBarcodeFood(barcode: string, food: CachedBarcodeFood): void {
  localStorage.setItem(cacheKeyPrefix + barcode, JSON.stringify(food))
}
