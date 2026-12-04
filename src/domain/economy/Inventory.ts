export interface Inventory {
  acorn: number
  glint: number
  heart: number
}
export type Resource = keyof Inventory

/** Adds `n` (a positive integer); anything else returns `inv` unchanged. */
export function gain(inv: Inventory, r: Resource, n: number): Inventory {
  if (!Number.isInteger(n) || n <= 0) return inv
  return { ...inv, [r]: inv[r] + n }
}

/** Subtracts `n`; null when `n` is not a non-negative integer or `inv` is short. */
export function spend(inv: Inventory, r: Resource, n: number): Inventory | null {
  if (!Number.isInteger(n) || n < 0 || inv[r] < n) return null
  return { ...inv, [r]: inv[r] - n }
}
