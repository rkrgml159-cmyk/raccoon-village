import { describe, expect, it } from 'vitest'
import {
  composeArtifact,
  validateArtifactSprite,
  type ArtifactSprite,
} from '../../../src/domain/homestead/ArtifactSprite'
import { ARTIFACT_DEFS, ARTIFACT_SPRITES, FOREST } from '../../../src/domain/sprites/catalog'
import type { FrameBuffer } from '../../../src/domain/sprites/Compose'

const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const
const SPRING = FOREST.palettes.spring

function opaque(buf: FrameBuffer): number {
  let n = 0
  for (let i = 3; i < buf.rgba.length; i += 4) if (buf.rgba[i] > 0) n++
  return n
}

function px(buf: FrameBuffer, x: number, y: number): number[] {
  const i = (y * buf.w + x) * 4
  return Array.from(buf.rgba.slice(i, i + 4))
}

function sprite(over: Partial<ArtifactSprite> = {}): ArtifactSprite {
  return {
    id: 't',
    size: [3, 2],
    ground: 1,
    rows: ['TL.', 'GGG'],
    fixed: { L: '#ffd27a' },
    ...over,
  }
}

describe('artifact sprite data', () => {
  it('every file passes validation and is keyed by its id', () => {
    for (const [key, def] of Object.entries(ARTIFACT_SPRITES)) {
      expect(def.id).toBe(key)
      expect(() => validateArtifactSprite(def)).not.toThrow()
    }
  })

  it('has every sprite and glow that ARTIFACT_DEFS names, plus the stash set', () => {
    const named = Object.values(ARTIFACT_DEFS).flatMap((d) =>
      d.glow ? [...d.sprites, d.glow] : d.sprites,
    )
    for (const id of [...named, 'stash-0', 'stash-1', 'stash-2', 'stash-3', 'stash-glint'])
      expect(ARTIFACT_SPRITES[id], id).toBeDefined()
  })

  it('keeps every sprite at most 48 px wide and stashes 20 wide, 12..20 high', () => {
    for (const def of Object.values(ARTIFACT_SPRITES)) expect(def.size[0]).toBeLessThanOrEqual(48)
    let lastH = 0
    for (let s = 0; s <= 3; s++) {
      const [w, h] = ARTIFACT_SPRITES[`stash-${s}`].size
      expect(w).toBe(20)
      expect(h).toBeGreaterThanOrEqual(Math.max(12, lastH))
      expect(h).toBeLessThanOrEqual(20)
      lastH = h
    }
  })

  it('paints every sprite in all four season palettes', () => {
    for (const season of SEASONS)
      for (const def of Object.values(ARTIFACT_SPRITES))
        expect(() => composeArtifact(def, FOREST.palettes[season])).not.toThrow()
  })

  it('ground-placed sprites touch their bottom row', () => {
    for (const def of Object.values(ARTIFACT_SPRITES)) {
      if (def.id === 'lantern-glow' || def.id === 'stash-glint') continue
      expect(def.ground, def.id).toBe(def.size[1] - 1)
      expect(def.rows[def.ground].replace(/\./g, '').length, def.id).toBeGreaterThan(0)
    }
  })

  it('tree leaves follow the season', () => {
    const spring = composeArtifact(ARTIFACT_SPRITES.tree, FOREST.palettes.spring)
    const autumn = composeArtifact(ARTIFACT_SPRITES.tree, FOREST.palettes.autumn)
    expect(spring.rgba).not.toEqual(autumn.rgba)
  })

  it('den grows with each stage, stash grows with each level', () => {
    const count = (id: string): number => opaque(composeArtifact(ARTIFACT_SPRITES[id], SPRING))
    expect(count('den-1')).toBeLessThan(count('den-2'))
    expect(count('den-2')).toBeLessThan(count('den-3'))
    expect(count('stash-0')).toBeLessThan(count('stash-1'))
    expect(count('stash-1')).toBeLessThan(count('stash-2'))
    expect(count('stash-2')).toBeLessThan(count('stash-3'))
  })
})

describe('composeArtifact', () => {
  it('paints palette roles from the palette and fixed roles from fixed', () => {
    const a = composeArtifact(sprite(), { T: '#102030', G: '#405060' })
    const b = composeArtifact(sprite(), { T: '#aabbcc', G: '#405060' })
    expect(px(a, 0, 0)).toEqual([0x10, 0x20, 0x30, 255])
    expect(px(a, 1, 0)).toEqual([0xff, 0xd2, 0x7a, 255])
    expect(px(b, 1, 0)).toEqual([0xff, 0xd2, 0x7a, 255])
    expect(px(a, 2, 0)).toEqual([0, 0, 0, 0])
    expect(px(a, 1, 1)).toEqual([0x40, 0x50, 0x60, 255])
  })

  it('throws when the palette lacks a role the sprite uses', () => {
    expect(() => composeArtifact(sprite(), { T: '#102030' })).toThrow(/artifact t: .*'G'/)
  })
})

describe('validateArtifactSprite', () => {
  const bad =
    (over: Record<string, unknown>): (() => unknown) =>
    () =>
      validateArtifactSprite({ ...sprite(), ...over })

  it('accepts a good sprite and one without fixed colours', () => {
    expect(validateArtifactSprite(sprite()).id).toBe('t')
    expect(validateArtifactSprite({ ...sprite(), rows: ['TT.', 'GGG'], fixed: undefined }).id).toBe(
      't',
    )
  })

  it('rejects ragged rows, unknown roles and bad shapes', () => {
    expect(bad({ rows: ['TL', 'GGG'] })).toThrow(/^artifact t: .*row 0/)
    expect(bad({ rows: ['TQ.', 'GGG'] })).toThrow(/^artifact t: .*'Q'/)
    expect(bad({ rows: ['TL.'] })).toThrow(/^artifact t: /)
    expect(bad({ size: [3] })).toThrow(/^artifact t: /)
    expect(bad({ ground: 2 })).toThrow(/^artifact t: .*ground/)
    expect(bad({ ground: 0.5 })).toThrow(/ground/)
    expect(bad({ rows: 'TL.' })).toThrow(/rows/)
    expect(() => validateArtifactSprite(null)).toThrow(/^artifact \?: /)
    expect(() => validateArtifactSprite({ ...sprite(), id: 3 })).toThrow(/^artifact \?: /)
  })

  it('rejects bad fixed colours', () => {
    expect(bad({ fixed: { L: 'yellow' } })).toThrow(/^artifact t: .*fixed/)
    expect(bad({ fixed: { LL: '#ffffff' } })).toThrow(/fixed/)
    expect(bad({ fixed: { T: '#ffffff' } })).toThrow(/fixed/)
    expect(bad({ fixed: [] })).toThrow(/fixed/)
  })
})
