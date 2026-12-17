import { describe, expect, it } from 'vitest'
import { FORBIDDEN, SUBTITLES } from '@domain/sprites/catalog'
import { SUBTITLE_TYPES, validateSubtitles } from '@domain/speech/Subtitles'

describe('data/dialogue/subtitles.json', () => {
  it('passes the validator', () => {
    expect(() => validateSubtitles(SUBTITLES, FORBIDDEN)).not.toThrow()
  })
  it.each(SUBTITLE_TYPES)('%s has at least 8 exchanges', (type) => {
    expect(SUBTITLES[type].length).toBeGreaterThanOrEqual(8)
  })
  it('every line is at most 14 characters and none repeats', () => {
    const lines = SUBTITLE_TYPES.flatMap((t) => SUBTITLES[t].flat())
    for (const l of lines) expect([...l].length).toBeLessThanOrEqual(14)
    expect(new Set(lines).size).toBe(lines.length)
  })
})
