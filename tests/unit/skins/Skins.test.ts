import { describe, expect, it } from 'vitest'
import { emptyHome, type Homestead, type Refusal } from '../../../src/domain/homestead/Homestead'
import {
  skinKey,
  skinLayers,
  unlock,
  validateSkin,
  wear,
  type SkinDef,
} from '../../../src/domain/skins/Skins'
import type { RigDef, SpriteState } from '../../../src/domain/sprites/types'
import { TEST_RULES as R } from '../economy/fixtures'

const STATES: SpriteState[] = [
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

function rig(id: string, anchors: Record<string, [number, number]>): RigDef {
  const frames = {} as RigDef['frames']
  const frameRate = {} as RigDef['frameRate']
  for (const s of STATES) {
    frames[s] = [
      { rows: ['.'], anchors },
      { rows: ['.'], anchors },
    ]
    frameRate[s] = 1
  }
  return { id, size: [1, 1], frames, frameRate }
}

const RIGS = { a: rig('a', { head: [1, 1] }), b: rig('b', { head: [2, 2] }) }

const def = (over: Partial<SkinDef> = {}): SkinDef => ({
  id: 'flower',
  slot: 'head',
  anchor: 'head',
  layer: 'above',
  rows: ['.p', 'pp'],
  colors: { p: '#ff88aa' },
  rigs: { a: { offset: [0, -1] }, b: { offset: [1, -2] } },
  ...over,
})

const ok = (r: Homestead | Refusal): Homestead => {
  if (typeof r === 'string') throw new Error(`refused: ${r}`)
  return r
}
const withGlint = (glint: number): Homestead => ({
  ...emptyHome(1, R.start),
  inventory: { ...R.start, glint },
})

describe('unlock', () => {
  it('spends glints and records the skin', () => {
    const h = ok(unlock(withGlint(3), 'flower', R))
    expect(h.inventory.glint).toBe(0)
    expect(h.unlockedSkins).toEqual(['flower'])
  })

  it('refuses when short', () => {
    expect(unlock(withGlint(2), 'flower', R)).toBe('short')
  })

  it('does not charge twice', () => {
    const h = ok(unlock(withGlint(9), 'flower', R))
    expect(unlock(h, 'flower', R)).toBe(h)
  })

  it('refuses an unknown id', () => {
    expect(unlock(withGlint(9), 'crown', R)).toBe('invalid')
  })
})

describe('wear', () => {
  const defs = {
    flower: def(),
    sunglasses: def({ id: 'sunglasses' }),
    candy: def({ id: 'candy', slot: 'hand' }),
  }
  const owned = (): Homestead => ({
    ...withGlint(0),
    unlockedSkins: ['flower', 'sunglasses', 'candy'],
  })

  it('refuses a skin that is not unlocked', () => {
    expect(wear(withGlint(0), 'r1', 'flower', defs)).toBe('invalid')
  })

  it('refuses an id without a definition', () => {
    const h = { ...owned(), unlockedSkins: ['ghost'] }
    expect(wear(h, 'r1', 'ghost', defs)).toBe('invalid')
  })

  it('replaces the skin in the same slot', () => {
    const h = ok(wear(ok(wear(owned(), 'r1', 'flower', defs)), 'r1', 'sunglasses', defs))
    expect(h.skins['r1'].head).toBe('sunglasses')
  })

  it('takes the skin off when worn again', () => {
    const h = ok(wear(ok(wear(owned(), 'r1', 'flower', defs)), 'r1', 'flower', defs))
    expect(h.skins['r1']).toEqual({})
  })

  it('keeps other slots', () => {
    const h = ok(wear(ok(wear(owned(), 'r1', 'flower', defs)), 'r1', 'candy', defs))
    expect(h.skins['r1']).toEqual({ head: 'flower', hand: 'candy' })
  })

  it('does not touch other residents or the input', () => {
    const before = owned()
    const h = ok(wear(before, 'r1', 'flower', defs))
    expect(before.skins).toEqual({})
    expect(h.skins['r2']).toBeUndefined()
  })
})

describe('skinKey', () => {
  it('sorts ids', () => {
    expect(skinKey({ head: 'flower', hand: 'candy' })).toBe('candy,flower')
  })
  it('is empty for nothing', () => {
    expect(skinKey(undefined)).toBe('')
    expect(skinKey({})).toBe('')
  })
})

describe('validateSkin', () => {
  it('accepts a good skin', () => {
    expect(validateSkin(def(), RIGS)).toEqual(def())
  })

  it('rejects a missing rig', () => {
    expect(() => validateSkin(def({ rigs: { a: { offset: [0, 0] } } }), RIGS)).toThrow(
      /skin flower:.*b/,
    )
  })

  it('rejects an anchor missing from some frame', () => {
    const bad = rig('b', { head: [2, 2] })
    bad.frames.sulk[1].anchors = {}
    expect(() => validateSkin(def(), { a: RIGS.a, b: bad })).toThrow(/skin flower:.*anchor/)
  })

  it('rejects a bad colour', () => {
    expect(() => validateSkin(def({ colors: { p: 'red' } }), RIGS)).toThrow(/skin flower:/)
  })

  it('rejects ragged rows', () => {
    expect(() => validateSkin(def({ rows: ['.p', 'p'] }), RIGS)).toThrow(/skin flower:/)
  })

  it('rejects a role without a colour', () => {
    expect(() => validateSkin(def({ rows: ['.q'] }), RIGS)).toThrow(/skin flower:/)
  })

  it('checks per-rig rows too', () => {
    const bad = def({ rigs: { a: { offset: [0, 0], rows: ['x'] }, b: { offset: [0, 0] } } })
    expect(() => validateSkin(bad, RIGS)).toThrow(/skin flower:/)
  })

  it('requires colors as an object even when every cell is transparent', () => {
    const blank = { ...def({ rows: ['..'] }), colors: undefined }
    expect(() => validateSkin(blank, RIGS)).toThrow(/skin flower:.*colors/)
    expect(() => validateSkin(def({ rows: ['..'], colors: [] as never }), RIGS)).toThrow(
      /skin flower:.*colors/,
    )
  })

  it('requires rigs as an object even when no rig is checked', () => {
    expect(() => validateSkin({ ...def(), rigs: undefined }, {})).toThrow(/skin flower:.*rigs/)
  })

  it('requires an integer offset pair per rig and per species', () => {
    const noOffset = def({ rigs: { a: {} as never, b: { offset: [0, 0] } } })
    expect(() => validateSkin(noOffset, RIGS)).toThrow(/skin flower:.*offset/)
    const halfPair = def({ species: { deer: [1] as never } })
    expect(() => validateSkin(halfPair, RIGS)).toThrow(/skin flower:.*deer/)
  })

  it('rejects a bad slot, layer or non-object', () => {
    expect(() => validateSkin(def({ slot: 'foot' as never }), RIGS)).toThrow(/skin flower:/)
    expect(() => validateSkin(def({ layer: 'side' as never }), RIGS)).toThrow(/skin flower:/)
    expect(() => validateSkin(null, RIGS)).toThrow(/skin/)
  })
})

describe('skinLayers', () => {
  const defs = {
    flower: def({ species: { deer: [2, 3] }, hide: ['sleep'] }),
    candy: def({
      id: 'candy',
      slot: 'hand',
      layer: 'below',
      rigs: { a: { offset: [5, 5], rows: ['p'] }, b: { offset: [0, 0] } },
    }),
  }

  it('is empty without skins', () => {
    expect(skinLayers(undefined, defs, 'a', 'deer')).toEqual([])
  })

  it('adds the species offset to the rig offset', () => {
    const [l] = skinLayers({ head: 'flower' }, defs, 'b', 'deer')
    expect(l.offset).toEqual([3, 1])
    expect(l.hide).toEqual(['sleep'])
    expect(l.slot).toBe('head')
  })

  it('uses the rig rows when given and no offset for other species', () => {
    const layers = skinLayers({ hand: 'candy' }, defs, 'a', 'deer')
    expect(layers[0].rows).toEqual(['p'])
    expect(layers[0].offset).toEqual([5, 5])
    expect(layers[0].hide).toEqual([])
  })

  it('orders by slot, not by insertion', () => {
    const slots = skinLayers({ hand: 'candy', head: 'flower' }, defs, 'a', 'x').map((l) => l.slot)
    expect(slots).toEqual(['head', 'hand'])
  })

  it('skips ids without a definition', () => {
    expect(skinLayers({ head: 'ghost' }, defs, 'a', 'x')).toEqual([])
  })

  it('skips a skin worn in a slot that is not its own', () => {
    expect(skinLayers({ hand: 'flower' }, defs, 'a', 'x')).toEqual([])
  })
})
