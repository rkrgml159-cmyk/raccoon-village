import { describe, expect, it } from 'vitest'
import { sameSlot, slotKey, slotX, validSlot } from '../../../src/domain/homestead/Slots'

describe('Slots', () => {
  it('spreads 5 columns evenly over the visible range', () => {
    expect(slotX(0, [0.05, 0.95])).toBeCloseTo(0.14)
    expect(slotX(2, [0.05, 0.95])).toBeCloseTo(0.5)
    expect(slotX(4, [0.25, 0.75])).toBeCloseTo(0.7)
  })

  it('validates lane 0..2 and integer column 0..4', () => {
    expect(validSlot({ lane: 2, i: 4 })).toBe(true)
    expect(validSlot({ lane: 3, i: 0 })).toBe(false)
    expect(validSlot({ lane: -1, i: 0 })).toBe(false)
    expect(validSlot({ lane: 0, i: 5 })).toBe(false)
    expect(validSlot({ lane: 0, i: 1.5 })).toBe(false)
  })

  it('compares and keys slots', () => {
    expect(sameSlot({ lane: 1, i: 2 }, { lane: 1, i: 2 })).toBe(true)
    expect(sameSlot({ lane: 1, i: 2 }, { lane: 2, i: 2 })).toBe(false)
    expect(slotKey({ lane: 1, i: 2 })).toBe('1:2')
  })
})
