import { describe, expect, it } from 'vitest'
import { stashLevel } from '../../../src/domain/homestead/Homestead'

describe('stashLevel', () => {
  const levels: [number, number] = [10, 30]

  it('maps acorns to the four pile sizes 0 / 1-9 / 10-29 / 30+', () => {
    expect(stashLevel(0, levels)).toBe(0)
    expect(stashLevel(1, levels)).toBe(1)
    expect(stashLevel(9, levels)).toBe(1)
    expect(stashLevel(10, levels)).toBe(2)
    expect(stashLevel(29, levels)).toBe(2)
    expect(stashLevel(30, levels)).toBe(3)
    expect(stashLevel(99999, levels)).toBe(3)
  })

  it('shows an empty stump for a negative or bad amount', () => {
    expect(stashLevel(-1, levels)).toBe(0)
    expect(stashLevel(NaN, levels)).toBe(0)
  })
})
