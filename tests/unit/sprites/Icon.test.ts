import { describe, expect, it } from 'vitest'
import { UI_ICONS } from '../../../src/domain/sprites/catalog'
import { composeIcon, validateIcon, type IconDef } from '../../../src/domain/sprites/Icon'

const ICONS = [
  'button-leaf',
  'acorn',
  'glint',
  'heart',
  'move',
  'remove',
  'upgrade',
  'invite',
  'slot',
]
const DIGITS = '0123456789'.split('')

function icon(over: Partial<IconDef> = {}): IconDef {
  return {
    id: 'i',
    size: [2, 2],
    rows: ['A.', 'BA'],
    colors: { A: '#102030', B: '#ffffff' },
    ...over,
  }
}

describe('UI icon data', () => {
  it('every file passes validation and is keyed by its id', () => {
    for (const [key, def] of Object.entries(UI_ICONS)) {
      expect(def.id).toBe(key)
      expect(() => validateIcon(def)).not.toThrow()
    }
  })

  it('has the 12x12 icons and 3x5 digits 0..9 that all differ', () => {
    for (const id of ICONS) expect(UI_ICONS[id]?.size, id).toEqual([12, 12])
    const digits = UI_ICONS.digits
    expect(digits.size).toEqual([3, 5])
    expect(Object.keys(digits.glyphs ?? {}).sort()).toEqual(DIGITS)
    const shapes = DIGITS.map((d) => composeIcon(digits, d).rgba.join())
    expect(new Set(shapes).size).toBe(10)
  })
})

describe('composeIcon', () => {
  it('paints rows with the icon colours and leaves dots transparent', () => {
    const buf = composeIcon(icon())
    expect([buf.w, buf.h]).toEqual([2, 2])
    expect(Array.from(buf.rgba)).toEqual([
      16, 32, 48, 255, 0, 0, 0, 0, 255, 255, 255, 255, 16, 32, 48, 255,
    ])
  })

  it('paints a named glyph instead of rows, and throws on a missing one', () => {
    const def = icon({ glyphs: { x: ['.B', '..'] } })
    expect(Array.from(composeIcon(def, 'x').rgba.slice(4, 8))).toEqual([255, 255, 255, 255])
    expect(Array.from(composeIcon(def, 'x').rgba.slice(0, 4))).toEqual([0, 0, 0, 0])
    expect(() => composeIcon(def, 'y')).toThrow(/^icon i: .*'y'/)
  })
})

describe('validateIcon', () => {
  const bad =
    (over: Record<string, unknown>): (() => unknown) =>
    () =>
      validateIcon({ ...icon(), ...over })

  it('accepts a good icon', () => {
    expect(validateIcon(icon({ glyphs: { x: ['AB', '..'] } })).id).toBe('i')
  })

  it('rejects ragged rows, unknown roles and bad shapes', () => {
    expect(bad({ rows: ['A', 'BA'] })).toThrow(/^icon i: .*row 0/)
    expect(bad({ rows: ['AC', 'BA'] })).toThrow(/^icon i: .*'C'/)
    expect(bad({ rows: ['A.'] })).toThrow(/^icon i: /)
    expect(bad({ size: [2, 0] })).toThrow(/^icon i: .*size/)
    expect(bad({ rows: 'A.' })).toThrow(/rows/)
    expect(() => validateIcon(undefined)).toThrow(/^icon \?: /)
  })

  it('rejects bad colours and bad glyphs', () => {
    expect(bad({ colors: { A: 'red', B: '#ffffff' } })).toThrow(/^icon i: .*colors/)
    expect(bad({ colors: { AB: '#ffffff' } })).toThrow(/colors/)
    expect(bad({ colors: null })).toThrow(/colors/)
    expect(bad({ glyphs: { x: ['A'] } })).toThrow(/^icon i: glyph x: /)
    expect(bad({ glyphs: { x: ['AQ', '..'] } })).toThrow(/'Q'/)
    expect(bad({ glyphs: { x: 'AB' } })).toThrow(/glyph x/)
    expect(bad({ glyphs: [] })).toThrow(/glyphs/)
  })
})
