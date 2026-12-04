import { expect, it } from 'vitest'
import { MIN_TOUCH, buttonBox, hitAt, type Box } from '@domain/homestead/DecorMenu'
import { RELICS } from '@domain/sprites/catalog'
import {
  BOOK_LINE_CHARS,
  BOOK_PAD,
  bookBox,
  bookHits,
  bookLayout,
  type View,
} from '@domain/story/BookLayout'

const WIDE = { width: 1920, height: 1080 }
const PHONE = { width: 390, height: 844 }
const SMALL = { width: 320, height: 568 }
const IDS = RELICS.map((r) => r.id)
const NONE = new Set<string>()
const inside = (b: Box, v: View) =>
  b.x >= 0 && b.y >= 0 && b.x + b.w <= v.width && b.y + b.h <= v.height
const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

it('bookBox: above the leaf on landscape, below it on portrait', () => {
  expect(bookBox(WIDE)).toEqual({ key: 'book', x: 1860, y: 960, w: 48, h: 48 })
  expect(bookBox(PHONE)).toEqual({ key: 'book', x: 330, y: 120, w: 48, h: 48 })
  for (const v of [WIDE, PHONE, SMALL]) expect(overlap(bookBox(v), buttonBox(v))).toBe(false)
})
it('landscape numbers', () => {
  const L = bookLayout(WIDE, IDS, NONE)
  expect(L.panel).toEqual({ key: 'panel', x: 700, y: 362, w: 520, h: 356 })
  expect(L.cells[0]).toMatchObject({ x: 740, y: 426, w: 56, h: 56 })
  expect(L.cells[16]).toMatchObject({ x: 868, y: 554 })
  expect(L.detail).toMatchObject({ y: 618, h: 84 })
  expect(L.fontPx).toBe(20)
})
it('portrait numbers', () => {
  const L = bookLayout(PHONE, IDS, NONE)
  expect(L.panel).toEqual({ key: 'panel', x: 12, y: 212, w: 366, h: 420 })
  expect(L.cells[0]).toMatchObject({ x: 39, y: 276 })
  expect(L.cells[16]).toMatchObject({ x: 103, y: 468 })
  expect(L.detail).toMatchObject({ y: 532 })
  expect(L.fontPx).toBe(15)
})
it.each([WIDE, PHONE, SMALL])(
  'fits, touch sized, no overlaps, a line of 22 fits (%o) (Review Focus 5)',
  (v) => {
    const L = bookLayout(v, IDS, NONE)
    expect(L.cells).toHaveLength(17)
    for (const b of [L.panel, ...L.cells]) expect(inside(b, v)).toBe(true)
    for (const c of L.cells) {
      expect(c.w).toBeGreaterThanOrEqual(MIN_TOUCH)
      expect(c.h).toBeGreaterThanOrEqual(MIN_TOUCH)
      expect(overlap(c, L.title) || overlap(c, L.detail)).toBe(false)
    }
    for (let i = 0; i < 17; i++)
      for (let j = i + 1; j < 17; j++) expect(overlap(L.cells[i], L.cells[j])).toBe(false)
    expect(L.fontPx * BOOK_LINE_CHARS).toBeLessThanOrEqual(L.panel.w - 2 * BOOK_PAD)
    const hits = bookHits(v, IDS, NONE)
    const b = bookBox(v)
    expect(hitAt(hits, b.x + 1, b.y + 1)?.key).toBe('book')
  },
)
it('found cells are relic:, the others empty:', () => {
  const L = bookLayout(WIDE, IDS, new Set(['coin']))
  expect(L.cells.filter((c) => c.key.startsWith('relic:')).map((c) => c.key)).toEqual([
    'relic:coin',
  ])
  expect(L.cells.filter((c) => c.key.startsWith('empty:'))).toHaveLength(16)
})
