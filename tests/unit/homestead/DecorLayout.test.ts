import { describe, expect, it } from 'vitest'
import {
  MIN_TOUCH,
  buttonBox,
  counterBoxes,
  hitAt,
  layoutRow,
  slotBox,
  tapOf,
  type Box,
} from '@domain/homestead/DecorMenu'

const PHONE = { width: 390, height: 844 }
const WIDE = { width: 1920, height: 1080 }
const VIEWS = [PHONE, WIDE]

const inside = (b: Box, v: { width: number; height: number }): boolean =>
  b.x >= 0 && b.y >= 0 && b.x + b.w <= v.width && b.y + b.h <= v.height
const overlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const keys = (n: number): string[] => Array.from({ length: n }, (_, i) => `k${i}`)

describe('buttonBox', () => {
  it.each(VIEWS)('is touch-sized, inside the view, 12 px from the bottom-right (%o)', (v) => {
    const b = buttonBox(v)
    expect(b.key).toBe('button')
    expect(b.w).toBeGreaterThanOrEqual(MIN_TOUCH)
    expect(b.h).toBeGreaterThanOrEqual(MIN_TOUCH)
    expect(inside(b, v)).toBe(true)
    expect(v.width - (b.x + b.w)).toBe(12)
    expect(v.height - (b.y + b.h)).toBe(12)
  })
})

describe('layoutRow', () => {
  for (const v of VIEWS) {
    for (const n of [2, 4, 6, 8]) {
      it(`${n} items on ${v.width}x${v.height}: touch-sized, inside, no overlaps`, () => {
        const button = buttonBox(v)
        const row = layoutRow(keys(n), v, button)
        expect(row.map((b) => b.key)).toEqual(keys(n))
        for (const b of row) {
          expect(b.w).toBeGreaterThanOrEqual(MIN_TOUCH)
          expect(b.h).toBeGreaterThanOrEqual(MIN_TOUCH)
          expect(inside(b, v)).toBe(true)
          expect(overlap(b, button)).toBe(false)
        }
        for (let i = 0; i < row.length; i++)
          for (let j = i + 1; j < row.length; j++) expect(overlap(row[i], row[j])).toBe(false)
      })
    }
  }

  it('wraps 8 items into two lines on a 390 px phone and keeps one line on 1920', () => {
    const lines = (v: { width: number; height: number }): number =>
      new Set(layoutRow(keys(8), v, buttonBox(v)).map((b) => b.y)).size
    expect(lines(PHONE)).toBe(2)
    expect(lines(WIDE)).toBe(1)
  })

  it('sits at the bottom', () => {
    const v = WIDE
    const row = layoutRow(keys(2), v, buttonBox(v))
    for (const b of row) expect(b.y + b.h).toBe(v.height - 12)
  })

  it('is empty without items', () => {
    expect(layoutRow([], PHONE, buttonBox(PHONE))).toEqual([])
  })
})

describe('counterBoxes', () => {
  it.each(VIEWS)('three counters with room for 5 digits, inside, apart (%o)', (v) => {
    const c = counterBoxes(v)
    expect(c.map((b) => b.key)).toEqual(['acorn', 'glint', 'heart'])
    for (const b of c) expect(inside(b, v)).toBe(true)
    expect(overlap(c[0], c[1]) || overlap(c[1], c[2]) || overlap(c[0], c[2])).toBe(false)
    expect(overlap(c[2], buttonBox(v))).toBe(false)
  })
})

describe('slotBox', () => {
  it('is at least touch-sized and stands on the slot', () => {
    const b = slotBox('slot:1:2', 100, 500)
    expect(b.w).toBeGreaterThanOrEqual(MIN_TOUCH)
    expect(b.h).toBeGreaterThanOrEqual(MIN_TOUCH)
    expect(b.x + b.w / 2).toBe(100)
    expect(b.y + b.h).toBeGreaterThanOrEqual(500)
  })

  it('covers a building picture as well', () => {
    const b = slotBox('artifact:1:2', 100, 500, { x: 60, y: 380, w: 80, h: 120 })
    expect(b.x).toBeLessThanOrEqual(60)
    expect(b.y).toBeLessThanOrEqual(380)
    expect(b.x + b.w).toBeGreaterThanOrEqual(140)
    expect(b.y + b.h).toBeGreaterThanOrEqual(500)
  })
})

describe('hitAt / tapOf', () => {
  const boxes: Box[] = [
    { key: 'item:den', x: 0, y: 0, w: 50, h: 50 },
    { key: 'slot:2:0', x: 0, y: 0, w: 100, h: 100 },
  ]

  it('gives the first box under the point', () => {
    expect(hitAt(boxes, 10, 10)?.key).toBe('item:den')
    expect(hitAt(boxes, 80, 80)?.key).toBe('slot:2:0')
    expect(hitAt(boxes, 200, 200)).toBeUndefined()
  })

  it('turns hit keys into taps', () => {
    expect(tapOf('button')).toEqual({ t: 'button' })
    expect(tapOf('item:den')).toEqual({ t: 'item', key: 'den' })
    expect(tapOf('slot:2:4')).toEqual({ t: 'slot', at: { lane: 2, i: 4 } })
    expect(tapOf('artifact:0:1')).toEqual({ t: 'artifact', at: { lane: 0, i: 1 } })
    expect(tapOf('nonsense')).toEqual({ t: 'outside' })
  })
})
