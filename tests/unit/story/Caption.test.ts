import { describe, expect, it } from 'vitest'
import { captionAlpha, captionShowing } from '@domain/story/Caption'

describe('captionAlpha', () => {
  it.each([
    [-1, 0],
    [0, 0],
    [200, 0.5],
    [400, 1],
    [2000, 1],
    [3600, 1],
    [3800, 0.5],
    [4000, 0],
    [5000, 0],
  ])('captionAlpha(%i) = %f', (ms, a) => expect(captionAlpha(ms)).toBeCloseTo(a, 6))
})

describe('captionShowing', () => {
  it.each([
    [-1, false],
    [0, true],
    [3999, true],
    [4000, false],
    [Infinity, false], // never shown
  ])('captionShowing(%d) = %s', (ms, on) => expect(captionShowing(ms)).toBe(on))
})
