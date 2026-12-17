import { describe, expect, it } from 'vitest'
import { FORBIDDEN } from '@domain/sprites/catalog'
import {
  MIN_EXCHANGES,
  SUBTITLE_MAX_CHARS,
  SUBTITLE_TYPES,
  validateSubtitles,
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
