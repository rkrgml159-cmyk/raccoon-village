import { describe, expect, it } from 'vitest'
import { sleeperSlots, stashLevel, stashShown } from '../../../src/domain/homestead/Homestead'
import { slotKey } from '../../../src/domain/homestead/Slots'
import { createResident, type Resident } from '../../../src/domain/resident/Resident'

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

const carrier = (id: string, load: 'acorn' | 'glint', amount: number): Resident => ({
  ...createResident(id, 0.5, { species: 'raccoon', variant: 'a', lane: 1, scale: 1 }),
  state: 'carry',
  errand: { act: 'carry', load, amount },
})

describe('stashShown', () => {
  const inv = { acorn: 10, glint: 4, heart: 0 }

  it('leaves out loads still on the way: two carriers', () => {
    const rs = [carrier('a', 'acorn', 3), carrier('b', 'glint', 1)]
    expect(stashShown(inv, rs)).toEqual({ acorn: 7, glint: 3 })
  })

  it('counts only residents in the carry state', () => {
    const done = { ...carrier('a', 'acorn', 3), state: 'idle' as const }
    expect(stashShown(inv, [done])).toEqual({ acorn: 10, glint: 4 })
  })

  it('never shows a negative pile', () => {
    expect(stashShown(inv, [carrier('a', 'acorn', 50), carrier('b', 'glint', 9)])).toEqual({
      acorn: 0,
      glint: 0,
    })
  })
})

describe('sleeperSlots', () => {
  const at = { lane: 2 as const, i: 3 }
  const base = createResident('r', 0.5, { species: 'raccoon', variant: 'a', lane: 1, scale: 1 })

  it('names the dens where a hidden resident sleeps', () => {
    const asleep: Resident = { ...base, hidden: true, errand: { act: 'sleep', at } }
    expect([...sleeperSlots([asleep])]).toEqual([slotKey(at)])
  })

  it('skips residents still walking to the den, or busy elsewhere', () => {
    const walking: Resident = { ...base, errand: { act: 'sleep', at } }
    const peeking: Resident = { ...base, hidden: true, errand: { act: 'peek', at } }
    const nowhere: Resident = { ...base, hidden: true, errand: { act: 'sleep' } }
    expect(sleeperSlots([walking, peeking, nowhere]).size).toBe(0)
  })
})
