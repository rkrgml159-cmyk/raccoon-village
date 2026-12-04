export const LANES = [
  { y: 0.62, scale: 0.8 },
  { y: 0.72, scale: 1.0 },
  { y: 0.82, scale: 1.2 },
] as const

/** A view narrower than this many widths per height is a portrait (phone) screen. */
export const PORTRAIT_RATIO = 1.2

export function isPortrait(view: { width: number; height: number }): boolean {
  return view.width / view.height < PORTRAIT_RATIO
}

export const X_RANGE: readonly [number, number] = [0.05, 0.95]

export function clampX(x: number, range: readonly [number, number] = X_RANGE): number {
  return Math.min(range[1], Math.max(range[0], x))
}

export function toScreen(
  lane: 0 | 1 | 2,
  x: number,
  viewport: { width: number; height: number },
): { px: number; py: number; scale: number } {
  const l = LANES[lane]
  return { px: x * viewport.width, py: l.y * viewport.height, scale: l.scale }
}

/** Shrinks the visible x-range by half a sprite width on both sides; never inverted. */
export function walkRangeFor(
  visible: readonly [number, number],
  halfSpriteFrac: number,
): readonly [number, number] {
  const lo = visible[0] + halfSpriteFrac
  const hi = visible[1] - halfSpriteFrac
  if (lo > hi) {
    const mid = (visible[0] + visible[1]) / 2
    return [mid, mid]
  }
  return [lo, hi]
}

/** Linear remap of x from one range into another; a collapsed range yields its centre. */
export function remapX(
  x: number,
  from: readonly [number, number],
  to: readonly [number, number],
): number {
  const span = from[1] - from[0]
  if (span <= 0 || to[1] <= to[0]) return (to[0] + to[1]) / 2
  return to[0] + ((x - from[0]) / span) * (to[1] - to[0])
}
