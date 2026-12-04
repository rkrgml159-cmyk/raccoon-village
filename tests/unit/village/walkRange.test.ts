import { describe, expect, it } from 'vitest'
import { SLOT_COLS, slotX, stashX } from '@domain/homestead/Slots'
import { joinId, joinerSpecies } from '@domain/village/Joining'
import { LANES, walkRangeFor } from '@domain/village/Lanes'
import { spriteScale } from '../../../src/render/spriteScale'
import { X_FALLBACK, joinerRange, walkRange } from '../../../src/render/scenes/villageSetup'

const PORTRAIT = [0.25, 0.75] as const
/** A narrow portrait phone with a 48px-wide sprite: half its body is wider than an edge slot gap. */
const ctx = (homestead: boolean) => ({
  view: { width: 400, height: 800 },
  visible: PORTRAIT,
  frameWidth: () => 48,
  homestead,
})

describe('joinId / joinerSpecies', () => {
  it('round-trips the species of an invited resident', () => {
    expect(joinId('red-panda', 3)).toBe('red-panda-j3')
    expect(joinerSpecies(joinId('red-panda', 3))).toBe('red-panda')
  })

  it('is undefined for ids that are not invites', () => {
    expect(joinerSpecies('raccoon-0')).toBeUndefined()
    expect(joinerSpecies('-j1')).toBeUndefined()
  })
})

describe('walkRange', () => {
  it('without rules is the visible range less half the sprite', () => {
    const half = ((48 / 2) * spriteScale(LANES[2].scale, { width: 400, height: 800 })) / 400
    expect(walkRange(ctx(false), 'raccoon', 2, 1)).toEqual(walkRangeFor(PORTRAIT, half))
  })

  it('with rules reaches both edge slots and the stash', () => {
    const [lo, hi] = walkRange(ctx(true), 'raccoon', 2, 1)
    for (const x of [slotX(0, PORTRAIT), slotX(SLOT_COLS - 1, PORTRAIT), stashX(PORTRAIT)]) {
      expect(x).toBeGreaterThanOrEqual(lo)
      expect(x).toBeLessThanOrEqual(hi)
    }
  })
})

describe('joinerRange', () => {
  it('gives an invite a range at its widest lane, inside the edge slots with rules', () => {
    const [lo, hi] = joinerRange(ctx(true), joinId('raccoon', 1))
    expect(lo).toBeLessThanOrEqual(slotX(0, PORTRAIT))
    expect(hi).toBeGreaterThanOrEqual(slotX(SLOT_COLS - 1, PORTRAIT))
  })

  it('falls back to X_FALLBACK for an unknown species or a non-invite id', () => {
    expect(joinerRange(ctx(true), joinId('dragon', 1))).toBe(X_FALLBACK)
    expect(joinerRange(ctx(true), 'raccoon-0')).toBe(X_FALLBACK)
  })

  it('falls back to X_FALLBACK for an id named after an inherited object key', () => {
    expect(joinerRange(ctx(true), 'constructor-j1')).toBe(X_FALLBACK)
    expect(joinerRange(ctx(true), '__proto__-j1')).toBe(X_FALLBACK)
  })
})
