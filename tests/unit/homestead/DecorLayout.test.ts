import { describe, expect, it } from 'vitest'
import {
  MIN_TOUCH,
  buttonBox,
  clearOf,
  counterBoxes,
  hitAt,
  layoutRow,
  slotBox,
  tapOf,
  type Box,
} from '@domain/homestead/DecorMenu'
import { slotX } from '@domain/homestead/Slots'
import { LANES } from '@domain/village/Lanes'
import { bookBox } from '@domain/story/BookLayout'

const PHONE = { width: 390, height: 844 }
const WIDE = { width: 1920, height: 1080 }
const VIEWS = [PHONE, WIDE]

const inside = (b: Box, v: { width: number; height: number }): boolean =>
  b.x >= 0 && b.y >= 0 && b.x + b.w <= v.width && b.y + b.h <= v.height
const overlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const keys = (n: number): string[] => Array.from({ length: n }, (_, i) => `k${i}`)

describe('buttonBox', () => {
  it.each(VIEWS)('is touch-sized, inside the view, 12 px from the right (%o)', (v) => {
    const b = buttonBox(v)
    expect(b.key).toBe('button')
    expect(b.w).toBeGreaterThanOrEqual(MIN_TOUCH)
    expect(b.h).toBeGreaterThanOrEqual(MIN_TOUCH)
    expect(inside(b, v)).toBe(true)
    expect(v.width - (b.x + b.w)).toBe(12)
  })

  it('sits bottom-right on a wide screen and top-right on a phone', () => {
    expect(buttonBox(WIDE)).toEqual({ key: 'button', x: 1860, y: 1020, w: 48, h: 48 })
    expect(buttonBox(PHONE)).toEqual({ key: 'button', x: 330, y: 60, w: 48, h: 48 })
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

  it('sits at the bottom on a wide screen', () => {
    const v = WIDE
    const row = layoutRow(keys(2), v, buttonBox(v))
    for (const b of row) expect(b.y + b.h).toBe(v.height - 12)
    for (const b of layoutRow(keys(8), v, buttonBox(v))) expect(b.y + b.h).toBe(1068)
  })

  it('on a phone starts level with the button and adds lines downwards', () => {
    const six = layoutRow(keys(6), PHONE, buttonBox(PHONE))
    expect(six.map((b) => b.x)).toEqual([73, 137, 201, 73, 137, 201])
    expect(six.map((b) => b.y)).toEqual([60, 60, 60, 132, 132, 132])
    const eight = layoutRow(keys(8), PHONE, buttonBox(PHONE))
    expect(eight.map((b) => b.x)).toEqual([41, 105, 169, 233, 41, 105, 169, 233])
    expect(eight.map((b) => b.y)).toEqual([60, 60, 60, 60, 132, 132, 132, 132])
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

describe('clearOf', () => {
  // Slot ground points on screen, as the scene's camera puts them (portrait: zoom 2 about 0.6 h).
  const grounds = (v: { width: number; height: number }) => {
    const portrait = v.width / v.height < 1.2
    const visible = portrait ? ([0.25, 0.75] as const) : ([0.05, 0.95] as const)
    const zoom = portrait ? 2 : 1
    const cy = portrait ? v.height * 0.6 : v.height / 2
    const out: { key: string; x: number; y: number }[] = []
    for (let lane = 0; lane < 3; lane++)
      for (let i = 0; i < 5; i++)
        out.push({
          key: `slot:${lane}:${i}`,
          x: (slotX(i, visible) * v.width - v.width / 2) * zoom + v.width / 2,
          y: (LANES[lane].y * v.height - cy) * zoom + v.height / 2,
        })
    return out
  }

  it('keeps the phone menu row and button off every slot', () => {
    const button = buttonBox(PHONE)
    const slots = grounds(PHONE).map((g) => slotBox(g.key, g.x, g.y))
    expect(slots).toHaveLength(15)
    for (const n of [6, 8])
      for (const item of layoutRow(keys(n), PHONE, button))
        for (const s of slots) expect(overlap(item, s)).toBe(false)
    for (const s of slots) expect(overlap(button, s)).toBe(false)
    const corner = slotBox('slot:2:4', 351, 793.36)
    expect(clearOf(corner, button)).toEqual({ key: 'slot:2:4', x: 327, y: 751.36, w: 48, h: 48 })
  })

  // A control over the bottom-right corner, where the leaf button used to sit on phones.
  const CORNER: Box = { key: 'button', x: 330, y: 784, w: 48, h: 48 }

  it('gives every slot on a 390x844 phone a 44x44 area a corner control does not cover', () => {
    for (const g of grounds(PHONE)) {
      const b = clearOf(slotBox(g.key, g.x, g.y), CORNER)
      expect(overlap(b, CORNER)).toBe(false)
      expect(b.w).toBeGreaterThanOrEqual(MIN_TOUCH)
      expect(b.h).toBeGreaterThanOrEqual(MIN_TOUCH)
      expect(inside(b, PHONE)).toBe(true)
    }
    const g = grounds(PHONE).find((s) => s.key === 'slot:2:4')!
    expect(overlap(slotBox(g.key, g.x, g.y), CORNER)).toBe(true)
  })

  it('also clears a building box on a covered slot', () => {
    const g = grounds(PHONE).find((s) => s.key === 'slot:2:4')!
    const bounds = { x: g.x - 30, y: g.y - 60, w: 60, h: 60 }
    const b = clearOf(slotBox('artifact:2:4', g.x, g.y, bounds), CORNER)
    expect(overlap(b, CORNER)).toBe(false)
    expect(b.h).toBeGreaterThanOrEqual(MIN_TOUCH)
  })

  it.each([PHONE, WIDE])(
    'the book button clears every slot, the menu row and the counters (%o)',
    (v) => {
      const book = bookBox(v)
      const slots = grounds(v).map((g) => slotBox(g.key, g.x, g.y))
      expect(slots).toHaveLength(15)
      for (const s of slots) expect(overlap(book, s)).toBe(false)
      for (const n of [2, 6, 8])
        for (const r of layoutRow(keys(n), v, buttonBox(v))) expect(overlap(book, r)).toBe(false)
      for (const c of counterBoxes(v)) expect(overlap(book, c)).toBe(false)
      expect(overlap(book, buttonBox(v))).toBe(false)
      expect(inside(book, v)).toBe(true)
    },
  )

  it('leaves boxes on a 1280x720 screen as they were', () => {
    const v = { width: 1280, height: 720 }
    for (const g of grounds(v)) {
      const b = slotBox(g.key, g.x, g.y)
      expect(clearOf(b, buttonBox(v))).toEqual(b)
    }
  })
})
