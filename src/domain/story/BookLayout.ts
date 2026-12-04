import { buttonBox, type Box } from '../homestead/DecorMenu'
import { isPortrait } from '../village/Lanes'

export type View = { width: number; height: number }

export const BOOK_MAX_W = 520
export const BOOK_PAD = 16
export const BOOK_CELL = 56
export const BOOK_GAP = 8
export const BOOK_TITLE_H = 40
export const BOOK_DETAIL_H = 84
/** A text line this many characters long fits across the panel. */
export const BOOK_LINE_CHARS = 22
/** Screen margin (as the leaf button's). */
const EDGE = 12
const MAX_FONT = 20

/** The book button: just above the leaf on a wide screen, just below it on a portrait phone. */
export function bookBox(view: View): Box {
  const leaf = buttonBox(view)
  const step = leaf.h + EDGE
  return { ...leaf, key: 'book', y: isPortrait(view) ? leaf.y + step : leaf.y - step }
}

export interface BookLayout {
  panel: Box
  title: Box
  cells: Box[]
  detail: Box
  fontPx: number
}

/**
 * The open book in the middle of the screen (spec 8): the chapter name, the relic grid in `ids`
 * order (`relic:<id>` when found, else `empty:<id>`), and the three-line text box at the bottom.
 */
export function bookLayout(
  view: View,
  ids: readonly string[],
  found: ReadonlySet<string>,
): BookLayout {
  const step = BOOK_CELL + BOOK_GAP
  const w = Math.min(BOOK_MAX_W, view.width - 2 * EDGE)
  const inner = w - 2 * BOOK_PAD
  const cols = Math.floor((inner + BOOK_GAP) / step)
  const rows = Math.ceil(ids.length / cols)
  const h = 2 * BOOK_PAD + BOOK_TITLE_H + BOOK_GAP + rows * step + BOOK_DETAIL_H
  const x = Math.floor((view.width - w) / 2)
  const y = Math.floor((view.height - h) / 2)
  const gridW = cols * BOOK_CELL + (cols - 1) * BOOK_GAP
  const gx = x + Math.floor((w - gridW) / 2)
  const gy = y + BOOK_PAD + BOOK_TITLE_H + BOOK_GAP
  const cells = ids.map((id, n) => ({
    key: `${found.has(id) ? 'relic' : 'empty'}:${id}`,
    x: gx + (n % cols) * step,
    y: gy + Math.floor(n / cols) * step,
    w: BOOK_CELL,
    h: BOOK_CELL,
  }))
  const left = x + BOOK_PAD
  return {
    panel: { key: 'panel', x, y, w, h },
    title: { key: 'title', x: left, y: y + BOOK_PAD, w: inner, h: BOOK_TITLE_H },
    cells,
    detail: { key: 'detail', x: left, y: gy + rows * step, w: inner, h: BOOK_DETAIL_H },
    fontPx: Math.min(MAX_FONT, Math.floor(inner / BOOK_LINE_CHARS)),
  }
}

/** Tap boxes while the book is open, front to back: book button, leaf, cells, then the panel. */
export function bookHits(view: View, ids: readonly string[], found: ReadonlySet<string>): Box[] {
  const { cells, panel } = bookLayout(view, ids, found)
  return [bookBox(view), buttonBox(view), ...cells, panel]
}
