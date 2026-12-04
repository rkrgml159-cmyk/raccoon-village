export const SLOT_COLS = 5
export const SLOT_LANES = 3

export interface SlotRef {
  lane: 0 | 1 | 2
  i: number
}

/** Centre x of column `i` inside the visible range `[lo, hi]`. */
export function slotX(i: number, visible: readonly [number, number]): number {
  const [lo, hi] = visible
  return lo + ((i + 0.5) / SLOT_COLS) * (hi - lo)
}

/** Stash: fixed spot, not a slot (spec 3.1), at this share of the visible range. */
const STASH_U = 0.2

/** Stash centre x inside the visible range; the sim walks carries to the same x. */
export function stashX(visible: readonly [number, number]): number {
  return visible[0] + STASH_U * (visible[1] - visible[0])
}

export function sameSlot(a: SlotRef, b: SlotRef): boolean {
  return a.lane === b.lane && a.i === b.i
}

export function validSlot(s: { lane: number; i: number }): s is SlotRef {
  return (
    Number.isInteger(s.lane) &&
    s.lane >= 0 &&
    s.lane < SLOT_LANES &&
    Number.isInteger(s.i) &&
    s.i >= 0 &&
    s.i < SLOT_COLS
  )
}

export function slotKey(s: SlotRef): string {
  return `${s.lane}:${s.i}`
}
