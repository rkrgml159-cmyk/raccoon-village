import { describe, expect, it } from 'vitest'
import { FORBIDDEN, RELICS, RELIC_TEXT, STORY_TEXT } from '@domain/sprites/catalog'
import {
  FIXED_RELICS,
  lineProblem,
  validateRelicText,
  validateRelics,
  validateStoryText,
} from '@domain/story/RelicData'

const def = (id: string, from: 'fixed' | 'dig', weight: number) => ({ id, from, weight })
const valid = () => [
  def('rusty-spoon', 'fixed', 0),
  def('calendar', 'fixed', 0),
  def('translator', 'fixed', 0),
  ...Array.from({ length: 14 }, (_, i) => def(`thing-${String.fromCharCode(97 + i)}`, 'dig', 1)),
]
const HANGUL = '\uac00'

describe('relic data (real files)', () => {
  it('17 relics: the 3 fixed first and in order, 14 dig weighing 28', () => {
    expect(RELICS).toHaveLength(17)
    expect(RELICS.slice(0, 3).map((r) => r.id)).toEqual([...FIXED_RELICS])
    const dig = RELICS.filter((r) => r.from === 'dig')
    expect(dig).toHaveLength(14)
    expect(dig.reduce((s, r) => s + r.weight, 0)).toBe(28)
  })
  it('every relic has exactly its three lines, each passing the line rules', () => {
    expect(Object.keys(RELIC_TEXT).sort()).toEqual(RELICS.map((r) => r.id).sort())
    for (const r of RELICS)
      for (const k of ['name', 'belief', 'trace'] as const)
        expect(lineProblem(RELIC_TEXT[r.id][k], FORBIDDEN), `${r.id}.${k}`).toBeUndefined()
  })
  it('five chapter names', () => {
    expect(STORY_TEXT.chapters).toHaveLength(5)
    for (const c of STORY_TEXT.chapters) expect(lineProblem(c, FORBIDDEN)).toBeUndefined()
  })
})

describe('validateRelics', () => {
  it('accepts 17', () => expect(validateRelics(valid())).toHaveLength(17))
  it('rejects 16', () => expect(() => validateRelics(valid().slice(0, 16))).toThrow(/relics: .*17/))
  it('rejects a duplicate id', () => {
    const d = valid()
    d[16].id = d[15].id
    expect(() => validateRelics(d)).toThrow(/relics: .*duplicate/)
  })
  it('rejects a missing fixed relic', () => {
    const d = valid()
    d[2] = def('thing-z', 'dig', 1)
    expect(() => validateRelics(d)).toThrow(/relics: .*fixed/)
  })
  it.each([0, -1, NaN])('rejects dig weight %s', (w) => {
    const d = valid()
    d[5].weight = w
    expect(() => validateRelics(d)).toThrow(/relics: .*weight/)
  })
})

describe('lineProblem', () => {
  it.each([
    ['', 'empty'],
    [HANGUL.repeat(23), 'long'],
    ['door 2', 'digit'],
    ['shine ✨', 'emoji'],
    [`a ${FORBIDDEN[0]} b`, 'forbidden'],
  ])('%j -> %s', (line, why) => expect(lineProblem(line, FORBIDDEN)).toBe(why))
  it('22 characters pass', () => expect(lineProblem(HANGUL.repeat(22), FORBIDDEN)).toBeUndefined())
  it('a custom maximum', () => {
    expect(lineProblem(HANGUL.repeat(15), FORBIDDEN, 14)).toBe('long')
    expect(lineProblem(HANGUL.repeat(14), FORBIDDEN, 14)).toBeUndefined()
    expect(lineProblem(HANGUL.repeat(23), FORBIDDEN, 30)).toBeUndefined()
  })
})

describe('validateRelicText / validateStoryText', () => {
  const ok = { name: 'a', belief: 'b', trace: 'c' }
  it('needs every id and no other', () => {
    expect(() => validateRelicText({ x: ok }, ['x', 'y'], [])).toThrow(/relic text y/)
    expect(() => validateRelicText({ x: ok, z: ok }, ['x'], [])).toThrow(/relic text z/)
  })
  it('checks every line', () =>
    expect(() => validateRelicText({ x: { ...ok, trace: '7' } }, ['x'], [])).toThrow(
      /relic text x/,
    ))
  it('needs five chapter names', () =>
    expect(() => validateStoryText({ chapters: ['a', 'b', 'c', 'd'] }, [])).toThrow())
})
