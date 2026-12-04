import { describe, expect, it } from 'vitest'
import { LANES } from '@domain/village/Lanes'
import { MAX_ART_W, artifactScale, clampArtifactX, spriteScale } from '@render/spriteScale'

const PHONE = { width: 390, height: 844 }
const WIDE = { width: 1920, height: 1080 }

describe('artifactScale', () => {
  it('portrait: buildings use the resident scale of their lane, not the column', () => {
    const got = LANES.map((l) => artifactScale(l.scale, PHONE, 39, true))
    expect(got[0]).toBeCloseTo(1.3, 9)
    expect(got[1]).toBeCloseTo(1.625, 9)
    expect(got[2]).toBeCloseTo(1.95, 9)
    for (const l of LANES)
      expect(artifactScale(l.scale, PHONE, 39, true)).toBe(spriteScale(l.scale, PHONE))
  })

  it('landscape: the resident scale, but never wider than one column', () => {
    expect(MAX_ART_W).toBe(48)
    expect(artifactScale(1.2, WIDE, 345.6, false)).toBeCloseTo(5.4, 9)
    expect(artifactScale(1.2, { width: 1280, height: 1024 }, 230.4, false)).toBeCloseTo(4.8, 9)
  })
})

describe('clampArtifactX', () => {
  it('keeps a picture inside the screen', () => {
    expect(clampArtifactX(351, 172, 390)).toBe(304)
    expect(clampArtifactX(39, 172, 390)).toBe(86)
    expect(clampArtifactX(195, 100, 390)).toBe(195)
  })

  it('centres a picture wider than the screen', () => {
    expect(clampArtifactX(195, 500, 390)).toBe(195)
    expect(clampArtifactX(20, 500, 390)).toBe(195)
  })
})
