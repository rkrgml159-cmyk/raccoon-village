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
