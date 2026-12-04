import { describe, expect, it } from 'vitest'
import { gain, spend, type Inventory } from '../../../src/domain/economy/Inventory'

const inv: Inventory = { acorn: 8, glint: 0, heart: 0 }

describe('gain', () => {
  it('adds a positive integer', () => {
    expect(gain(inv, 'acorn', 1).acorn).toBe(9)
  })
  it.each([-1, NaN, 0.5, 0])('ignores %s', (n) => {
    expect(gain(inv, 'acorn', n)).toEqual(inv)
  })
  it('does not mutate', () => {
    gain(inv, 'glint', 3)
    expect(inv.glint).toBe(0)
  })
})

describe('spend', () => {
  it('subtracts', () => {
    expect(spend(inv, 'acorn', 5)!.acorn).toBe(3)
  })
  it('allows spending exactly everything', () => {
    expect(spend(inv, 'acorn', 8)!.acorn).toBe(0)
  })
  it.each([9, NaN, -1, 0.5])('refuses %s', (n) => {
    expect(spend(inv, 'acorn', n)).toBeNull()
  })
})
