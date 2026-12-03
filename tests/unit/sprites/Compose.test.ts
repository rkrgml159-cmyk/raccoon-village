import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { composeFrame } from '../../../src/domain/sprites/Compose'
import { PARTS, RIGS, SPECIES } from '../../../src/domain/sprites/catalog'
import { resolveVariant, type ResolvedVariant } from '../../../src/domain/sprites/Palette'
import type { SkinLayer } from '../../../src/domain/skins/Skins'
import type { Frame, PartDef, RigDef, SpriteState } from '../../../src/domain/sprites/types'

const frame: Frame = { rows: ['....', '.BB.', '.BB.', '.L..'], anchors: { head: [1, 1] } }
const states: SpriteState[] = [
  'idle',
  'walk',
  'sit',
  'sleep',
  'shake',
  'interact_a',
  'interact_b',
  'happy',
  'sulk',
]
const rig: RigDef = {
  id: 'r',
  size: [4, 4],
  frames: Object.fromEntries(states.map((s) => [s, [frame]])) as RigDef['frames'],
  frameRate: Object.fromEntries(states.map((s) => [s, 1])) as RigDef['frameRate'],
}
const variant = (extra: Record<string, [number, number, number]> = {}): ResolvedVariant => ({
  palette: { B: [255, 0, 0], L: [0, 255, 0], M: [0, 0, 255], m: [9, 9, 9], ...extra },
  overlays: ['p'],
  bodyScale: 1,
})
const part = (over: Partial<PartDef>): PartDef => ({
  id: 'p',
  rigs: ['r'],
  anchor: 'head',
  layer: 'above',
  offset: [0, 0],
  rows: ['M'],
  ...over,
})
const px = (b: { w: number; rgba: Uint8ClampedArray }, x: number, y: number) =>
  Array.from(b.rgba.slice((y * b.w + x) * 4, (y * b.w + x) * 4 + 4))
const run = (p: PartDef, v = variant(), state: SpriteState = 'idle') =>
  composeFrame({ rig, state, index: 0, variant: v, parts: { p } })

describe('composeFrame', () => {
  it('paints body roles with palette', () => {
    const v = { ...variant(), overlays: [] }
    const b = composeFrame({ rig, state: 'idle', index: 0, variant: v, parts: {} })
    expect(px(b, 1, 1)).toEqual([255, 0, 0, 255])
    expect(px(b, 1, 3)).toEqual([0, 255, 0, 255])
    expect(px(b, 0, 0)[3]).toBe(0)
  })
  it('places an above part at anchor + offset', () => {
    expect(px(run(part({ offset: [1, -1] })), 2, 0)).toEqual([0, 0, 255, 255])
  })
  it('below part is covered by body', () => {
    expect(px(run(part({ layer: 'below' })), 1, 1)).toEqual([255, 0, 0, 255])
  })
  it('below part shows where the body is transparent', () => {
    expect(px(run(part({ layer: 'below', offset: [-1, 0] })), 0, 1)).toEqual([0, 0, 255, 255])
  })
  it('transparent part pixels leave the body untouched', () => {
    expect(px(run(part({ rows: ['.'] })), 1, 1)).toEqual([255, 0, 0, 255])
  })
  it('uses state-specific rows', () => {
    const p = part({ states: { sit: { offset: [0, 0], rows: ['m'] } } })
    expect(px(run(p, variant(), 'sit'), 1, 1)).toEqual([9, 9, 9, 255])
    expect(px(run(p, variant(), 'idle'), 1, 1)).toEqual([0, 0, 255, 255])
  })
  it('clips parts outside the canvas', () => {
    const b = run(part({ offset: [3, 3], rows: ['MM', 'MM'] }))
    expect(b.rgba.length).toBe(64)
    expect(px(b, 0, 0)[3]).toBe(0)
    expect(px(run(part({ offset: [-5, -5], rows: ['MM', 'MM'] })), 0, 0)[3]).toBe(0)
  })
  it('X uses fixed color', () => {
    const b = run(part({ rows: ['X'], fixed: '#123456' }))
    expect(px(b, 1, 1)).toEqual([18, 52, 86, 255])
    expect(() => run(part({ rows: ['X'] }))).toThrow(/fixed/)
  })
  it('missing palette role throws', () => {
    const v = variant()
    delete v.palette.L
    expect(() => run(part({}), v)).toThrow(/role 'L'/)
  })
  it('missing part throws', () => {
    expect(() =>
      composeFrame({ rig, state: 'idle', index: 0, variant: variant(), parts: { q: part({}) } }),
    ).toThrow(/part 'p' not found/)
  })
})

describe('composeFrame without skins is unchanged', () => {
  // sha1 of every frame of every state (states sorted) as composed before skins existed.
  const GOLDEN: [string, string, string][] = [
    ['raccoon', 'grey|common|default|3|normal', 'dc4b9818071e59c4a8aad4d8329a21c261fd8844'],
    ['fox', 'red', 'ce31932772dcb7a2b5adc1b2a5fbe1d6f5cd3c2d'],
    ['black-bear', 'black', 'a19beba20f857633cbc01dee0b57c4af2527edc1'],
    ['roe-deer', 'red-brown', '8cbffe4ddef58180a6c7e81ca92fb37351a5c777'],
    ['magpie', 'pied', '22a910730b29525d52c11015c661b637f5c2dc96'],
    ['human', 'skin-1|adult|short|none|adult', '73300d30ba1891175f87ed7352e0aa671e9d132e'],
    ['human', 'skin-1|elder|short|none|elder', 'd6fb4d70bb9915f6f2a3672d93daec983a15de1d'],
  ]
  it.each(GOLDEN)('%s %s', (id, v, sha) => {
    const sp = SPECIES[id]
    const r = RIGS[sp.rig]
    const resolved = resolveVariant(sp, v)
    const plain = createHash('sha1')
    const empty = createHash('sha1')
    for (const state of (Object.keys(r.frames) as SpriteState[]).sort()) {
      r.frames[state].forEach((_f, index) => {
        const input = { rig: r, state, index, variant: resolved, parts: PARTS }
        plain.update(composeFrame(input).rgba)
        empty.update(composeFrame({ ...input, skins: [] }).rgba)
      })
    }
    expect(plain.digest('hex')).toBe(sha)
    expect(empty.digest('hex')).toBe(sha)
  })
})

describe('composeFrame with skins', () => {
  const layer = (over: Partial<SkinLayer> = {}): SkinLayer => ({
    anchor: 'head',
    layer: 'above',
    offset: [1, -1],
    rows: ['s'],
    colors: { s: '#102030' },
    slot: 'head',
    hide: [],
    ...over,
  })
  const bare: ResolvedVariant = { ...variant(), overlays: [] }
  const go = (
    skins: SkinLayer[],
    state: SpriteState = 'idle',
    v = bare,
    parts: Record<string, PartDef> = {},
  ) => composeFrame({ rig, state, index: 0, variant: v, parts, skins })

  it('paints the skin at anchor + offset in its own colour', () => {
    expect(px(go([layer()]), 2, 0)).toEqual([16, 32, 48, 255])
  })

  it('draws an above skin over the body and a below skin under it', () => {
    expect(px(go([layer({ offset: [0, 0] })]), 1, 1)).toEqual([16, 32, 48, 255])
    expect(px(go([layer({ offset: [0, 0], layer: 'below' })]), 1, 1)).toEqual([255, 0, 0, 255])
    expect(px(go([layer({ offset: [-1, 0], layer: 'below' })]), 0, 1)).toEqual([16, 32, 48, 255])
  })

  it('draws a below skin over a below part and an above skin over an above part', () => {
    const v = variant()
    const below = { p: part({ layer: 'below', offset: [-1, 0] }) }
    const underSkin = layer({ layer: 'below', offset: [-1, 0] })
    expect(px(go([underSkin], 'idle', v, below), 0, 1)).toEqual([16, 32, 48, 255])
    const overSkin = layer({ offset: [0, 0] })
    expect(px(go([overSkin], 'idle', v, { p: part({}) }), 1, 1)).toEqual([16, 32, 48, 255])
  })

  it('throws when the skin anchor is not in the frame', () => {
    expect(() => go([layer({ anchor: 'back' })])).toThrow(/anchor 'back'/)
  })

  it('leaves transparent skin cells alone', () => {
    expect(px(go([layer({ rows: ['.'], offset: [0, 0] })]), 1, 1)).toEqual([255, 0, 0, 255])
  })

  it('skips a skin in a state it hides in', () => {
    const hidden = go([layer({ hide: ['sit'] })], 'sit')
    expect(Array.from(hidden.rgba)).toEqual(Array.from(go([], 'sit').rgba))
    expect(px(go([layer({ hide: ['sit'] })], 'idle'), 2, 0)).toEqual([16, 32, 48, 255])
  })

  it('drops a part whose slot a skin takes, keeps it for other slots', () => {
    const v = variant()
    const cane = { p: part({ slot: 'hand', offset: [1, 0] }) }
    const hand = layer({ slot: 'hand', rows: ['.'] })
    expect(px(go([hand], 'idle', v, cane), 2, 1)).toEqual([255, 0, 0, 255])
    expect(px(go([layer()], 'idle', v, cane), 2, 1)).toEqual([0, 0, 255, 255])
  })
})
