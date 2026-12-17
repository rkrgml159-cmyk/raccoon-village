import { describe, expect, it } from 'vitest'
import { FORBIDDEN } from '@domain/sprites/catalog'
import {
  MIN_EXCHANGES,
  SUBTITLE_MAX_CHARS,
  SUBTITLE_TYPES,
  subtitleFor,
  validateSubtitles,
  type SubtitlesData,
} from '@domain/speech/Subtitles'

const G = '\uac00'
let n = 0
const line = () => `${G}${String.fromCharCode(0x4e00 + n++)}`
const pairs = (k: number) => Array.from({ length: k }, () => [line(), line()])
const good = (): Record<string, string[][]> => ({
  greet: pairs(8),
  chat: pairs(8),
  groom: pairs(8),
  makeUp: pairs(8),
})

describe('validateSubtitles', () => {
  it('constants', () => {
    expect(SUBTITLE_MAX_CHARS).toBe(14)
    expect(MIN_EXCHANGES).toBe(8)
  })
  it('good data passes and only the four types come back', () => {
    const out = validateSubtitles({ ...good(), extra: [['x', 'y']] }, FORBIDDEN)
    expect(Object.keys(out).sort()).toEqual([...SUBTITLE_TYPES].sort())
  })
  it('not an object', () => {
    expect(() => validateSubtitles(null, FORBIDDEN)).toThrow('subtitles:')
    expect(() => validateSubtitles([], FORBIDDEN)).toThrow('subtitles:')
  })
  it('a missing type', () => {
    const d = good()
    delete d.groom
    expect(() => validateSubtitles(d, FORBIDDEN)).toThrow(/groom/)
  })
  it('a type that is not an array', () => {
    const d = good() as Record<string, unknown>
    d.chat = 'x'
    expect(() => validateSubtitles(d, FORBIDDEN)).toThrow(/chat must be an array/)
  })
  it('a pair that is not an array', () => {
    const d = good() as Record<string, unknown[]>
    d.greet[0] = 'ab'
    expect(() => validateSubtitles(d, FORBIDDEN)).toThrow(/greet\[0\] must be two strings/)
  })
  it('seven exchanges are too few', () => {
    const d = good()
    d.chat = pairs(7)
    expect(() => validateSubtitles(d, FORBIDDEN)).toThrow(/chat/)
  })
  it('a pair with three strings', () => {
    const d = good()
    d.greet[2] = [line(), line(), line()]
    expect(() => validateSubtitles(d, FORBIDDEN)).toThrow(/greet\[2\]/)
  })
  it('a pair with a non-string', () => {
    const d = good() as Record<string, unknown[]>
    d.makeUp[0] = [line(), 5]
    expect(() => validateSubtitles(d, FORBIDDEN)).toThrow(/makeUp\[0\]/)
  })
  it('an empty line', () => {
    const d = good()
    d.chat[1][1] = ''
    expect(() => validateSubtitles(d, FORBIDDEN)).toThrow(/chat\[1\]\.b empty/)
  })
  it('14 chars pass and 15 chars fail', () => {
    const ok = good()
    ok.groom[0][0] = G.repeat(14)
    expect(() => validateSubtitles(ok, FORBIDDEN)).not.toThrow()
    const d = good()
    d.groom[0][0] = G.repeat(15)
    expect(() => validateSubtitles(d, FORBIDDEN)).toThrow(/groom\[0\]\.a long/)
  })
  it('a digit', () => {
    const d = good()
    d.greet[0][0] = `${G}1`
    expect(() => validateSubtitles(d, FORBIDDEN)).toThrow(/greet\[0\]\.a digit/)
  })
  it('an emoji', () => {
    const d = good()
    d.greet[0][1] = `${G}\u{1F600}`
    expect(() => validateSubtitles(d, FORBIDDEN)).toThrow(/greet\[0\]\.b emoji/)
  })
  it('a forbidden word', () => {
    const d = good()
    d.makeUp[3][0] = `${G}${FORBIDDEN[0]}${G}`
    expect(() => validateSubtitles(d, FORBIDDEN)).toThrow(/makeUp\[3\]\.a forbidden/)
  })
  it('the same line twice anywhere in the file', () => {
    const d = good()
    d.chat[0][0] = d.greet[0][0]
    expect(() => validateSubtitles(d, FORBIDDEN)).toThrow('subtitles: duplicate line')
  })
})

describe('subtitleFor', () => {
  const mk = (t: string) =>
    Array.from({ length: 8 }, (_, i) => [`\uac00${t}a${i}`, `\ub098${t}b${i}`] as const)
  const data: SubtitlesData = {
    greet: mk('g'),
    chat: mk('c'),
    groom: mk('r'),
    makeUp: mk('m'),
  }
  const all = new Set(SUBTITLE_TYPES.flatMap((t) => data[t].flat()))
  /** A duet step; the pair is part of the key, so tests fix it unless they vary it. */
  const du = (id: string, type: string, step: number, a = 'r-1', b = 'r-2') => ({
    id,
    type,
    step,
    a,
    b,
  })
  const steps = Array.from({ length: 20 }, (_, i) => i)

  it('a type outside the four gives nothing', () => {
    expect(subtitleFor(data, du('duet-1', 'quarrel', 0), 1)).toBeUndefined()
  })
  it('chance 0 never attaches', () => {
    for (const step of steps) {
      expect(subtitleFor(data, du('duet-1', 'chat', step), 0)).toBeUndefined()
    }
  })
  it('chance 1 always attaches a line from the data', () => {
    for (const step of steps) {
      const s = subtitleFor(data, du('duet-1', 'chat', step), 1)
      expect(typeof s).toBe('string')
      expect(all.has(s as string)).toBe(true)
    }
  })
  it('is deterministic', () => {
    const d = du('duet-7', 'greet', 3)
    expect(subtitleFor(data, d, 0.5)).toBe(subtitleFor(data, d, 0.5))
  })
  it('fixed values (a saved village keeps its subtitles across builds)', () => {
    expect(subtitleFor(data, du('duet-7', 'greet', 3), 1)).toBe('\ub098gb5')
    expect(subtitleFor(data, du('duet-7', 'greet', 2), 1)).toBe('\uac00ga5')
    expect(subtitleFor(data, du('duet-12', 'makeUp', 0), 1)).toBe('\uac00ma7')
    expect(subtitleFor(data, du('duet-12', 'groom', 5), 1)).toBe('\ub098rb5')
  })
  it('the line belongs to the requested type', () => {
    for (const type of SUBTITLE_TYPES) {
      const s = subtitleFor(data, du('duet-3', type, 1), 1) as string
      expect(data[type].flat()).toContain(s)
    }
  })
  it('attaches per step: one half of an exchange can be understood alone', () => {
    const at = (id: string, step: number) =>
      subtitleFor(data, du(id, 'chat', step), 0.5) !== undefined
    expect([at('duet-15', 0), at('duet-15', 1)]).toEqual([true, false])
    expect([at('duet-0', 0), at('duet-0', 1)]).toEqual([false, true])
  })
  it('a and b of one exchange come from the same pair', () => {
    for (const type of SUBTITLE_TYPES) {
      for (const base of [0, 2, 4]) {
        const a = subtitleFor(data, du('duet-9', type, base), 1)
        const b = subtitleFor(data, du('duet-9', type, base + 1), 1)
        const pair = data[type].find((p) => p[0] === a)
        expect(pair).toBeDefined()
        expect(pair?.[1]).toBe(b)
      }
    }
  })
  it('chance 0.5 attaches about half', () => {
    let n = 0
    for (let i = 0; i < 400; i++) {
      if (subtitleFor(data, du(`duet-${i}`, 'chat', 0), 0.5) !== undefined) n++
    }
    expect(n).toBeGreaterThanOrEqual(120)
    expect(n).toBeLessThanOrEqual(280)
  })
  it('the same id with another pair is another roll (ids restart on every load)', () => {
    const at = (a: string, b: string) =>
      [0, 1, 2, 3].map((step) => subtitleFor(data, du('duet-0', 'greet', step, a, b), 0.5))
    expect(at('r-1', 'r-2')).not.toEqual(at('r-3', 'r-4'))
    expect(at('r-1', 'r-2')).not.toEqual(at('r-2', 'r-1'))
  })
  it('different ids pick different exchanges', () => {
    const picked = new Set<string>()
    for (let i = 0; i < 40; i++) {
      picked.add(subtitleFor(data, du(`duet-${i}`, 'chat', 0), 1) as string)
    }
    expect(picked.size).toBeGreaterThan(1)
  })
})
