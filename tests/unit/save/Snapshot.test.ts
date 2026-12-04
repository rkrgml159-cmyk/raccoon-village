/* eslint-disable @typescript-eslint/no-explicit-any -- tests edit hostile JSON of unknown shape */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TEST_RULES as R } from '../economy/fixtures'
import { BEHAVIOR_TRAITS, RELICS, SPECIES } from '@domain/sprites/catalog'
import { ensureStory, isBeast, type StoryState } from '@domain/story/Story'
import { fullVillage } from '../economy/harness'
import { allVariants } from '@domain/sprites/SpriteRegistry'
import { resolveVariant } from '@domain/sprites/Palette'
import { profileFor } from '@domain/resident/UtilityAI'
import { applyOffline } from '@domain/economy/Offline'
import { build } from '@domain/homestead/Homestead'
import { mulberry32 } from '@domain/rng'
import { duetHeart } from '@domain/village/Homesteading'
import { slotX } from '@domain/homestead/Slots'
import { pairKey } from '@domain/social/Relations'
import type { SimEnv, VillageState } from '@domain/village/Simulation'
import type { Resident } from '@domain/resident/Resident'
import { createHomeVillage, invite, type JoinInput } from '@domain/village/Joining'
import {
  MAX_RAW,
  MAX_SAVED_RESIDENTS,
  MAX_SCALE,
  MAX_STOCK,
  MIN_SCALE,
  SAVE_VERSION,
  followSnapshot,
  fromSnapshot,
  migrate,
  parseSnapshot,
  toSnapshot,
  type SaveCatalog,
  type VillageSnapshot,
} from '@domain/save/Snapshot'

const RANGE = [0.05, 0.95] as const
const SAVED_AT = 1_700_000_000_000
const input: JoinInput = {
  species: SPECIES,
  variantsOf: (_id, sp) => allVariants(sp),
  bodyScaleOf: (id, v) => resolveVariant(SPECIES[id], v).bodyScale,
}
const env: SimEnv = {
  phase: 'day',
  speed: 1,
  walkRangeOf: () => RANGE,
  profileOf: (sp) => profileFor(SPECIES[sp]),
  nocturnalOf: (sp) => SPECIES[sp].nocturnal ?? false,
  traitTable: BEHAVIOR_TRAITS,
  rules: R,
  slotX: (i) => slotX(i, RANGE),
}
const catalog: SaveCatalog = {
  species: Object.keys(SPECIES),
  skins: Object.keys(R.skins),
  kinds: Object.keys(R.artifacts),
  variants: Object.fromEntries(Object.entries(SPECIES).map(([id, sp]) => [id, allVariants(sp)])),
  relics: RELICS.map((r) => r.id),
}

/** Three residents, four artifacts, skins, relations, met and a petted resident. */
function village(): VillageState {
  let s = createHomeVillage(11, input, R)
  s = { ...s, home: { ...s.home, inventory: { acorn: 200, glint: 9, heart: 40 } } }
  for (const [kind, lane, i] of [
    ['den', 0, 0],
    ['tree', 1, 2],
    ['bench', 2, 4],
    ['well', 0, 3],
  ] as const) {
    const built = build(s.home, kind, { lane, i }, R)
    if (typeof built === 'string') throw new Error(`build refused: ${built}`)
    s = { ...s, home: built }
  }
  // a stocked tree and an upgraded den, as after some play
  s.home.artifacts = s.home.artifacts.map((a) =>
    a.kind === 'tree' ? { ...a, stock: 1.5 } : a.kind === 'den' ? { ...a, stage: 2, spent: 20 } : a,
  )
  for (let n = 0; n < 2; n++) {
    const r = invite(s, input, env, R)
    if (typeof r === 'string') throw new Error(`invite refused: ${r}`)
    s = r.state
  }
  const [a, b, c] = s.residents.map((r) => r.id)
  s.relations.add(a, b, 0.4)
  s.relations.add(b, c, -0.3)
  s.met.add(pairKey(a, b))
  s.met.add(pairKey(b, c))
  s.simMs = 123_456
  s.realMs = 999
  s.home = {
    ...s.home,
    unlockedSkins: ['flower', 'scarf'],
    skins: { [a]: { head: 'flower', neck: 'scarf' }, [c]: { hand: 'candy' } },
    pettedAt: { [b]: SAVED_AT - 5000 },
  }
  // runtime-only things that must not be saved
  s.residents = s.residents.map((r, i) =>
    i === 1 ? { ...r, state: 'sleep', hidden: true, errand: { act: 'sleep' } } : r,
  )
  s.avoidUntil[pairKey(a, c)] = 5
  s.quarrelAt[pairKey(a, c)] = 6
  s.lastDuetAt[pairKey(a, b)] = 7
  s.home.heartAt[pairKey(a, b)] = 8
  return s
}

const snapOf = (s: VillageState): VillageSnapshot => toSnapshot(s, RANGE, SAVED_AT)
const rawOf = (s: VillageState): string => JSON.stringify(snapOf(s))
const parse = (obj: unknown): VillageSnapshot | null => parseSnapshot(JSON.stringify(obj), catalog)
const edited = (fn: (o: Record<string, any>) => void): VillageSnapshot | null => {
  const o = JSON.parse(rawOf(village())) as Record<string, any>
  fn(o)
  return parse(o)
}

describe('toSnapshot', () => {
  it('stamps the version and the saved time, and keeps what spec 8.1 lists', () => {
    const s = village()
    const snap = snapOf(s)
    expect(snap.v).toBe(SAVE_VERSION)
    expect(snap.v).toBe(1)
    expect(snap.savedAt).toBe(SAVED_AT)
    expect(snap.simMs).toBe(123_456)
    expect(snap.residents).toHaveLength(3)
    expect(snap.artifacts).toHaveLength(4)
    expect(snap.joins).toBe(2)
    expect(snap.met).toHaveLength(2)
    expect(snap.relations).toHaveLength(2)
  })

  it('maps x to u inside the visible range, clamped to 0..1', () => {
    const s = village()
    const at = (x: number, range: readonly [number, number]): number =>
      toSnapshot({ ...s, residents: [{ ...s.residents[0], x }] }, range, 0).residents[0].u
    expect(at(0.5, [0.05, 0.95])).toBeCloseTo(0.5, 12)
    expect(at(0.05, [0.05, 0.95])).toBe(0)
    expect(at(0.0, [0.05, 0.95])).toBe(0)
    expect(at(2, [0.05, 0.95])).toBe(1)
  })

  it('does not save runtime state', () => {
    const text = rawOf(village())
    for (const word of [
      'avoidUntil',
      'quarrelAt',
      'lastDuetAt',
      'heartAt',
      'duets',
      'errand',
      'hidden',
    ])
      expect(text).not.toContain(word)
  })
})

describe('fromSnapshot', () => {
  it('reads u against the range of the new screen (Review Focus 3)', () => {
    const base = parse(JSON.parse(rawOf(village())))!
    const withU = (u: number): VillageSnapshot => ({
      ...base,
      residents: base.residents.map((r) => ({ ...r, u })),
    })
    const xAt = (u: number, range: readonly [number, number]): number =>
      fromSnapshot(withU(u), range).residents[0].x
    expect(xAt(0.5, [0.25, 0.75])).toBeCloseTo(0.5, 12)
    expect(xAt(0, [0.25, 0.75])).toBeCloseTo(0.25, 12)
    expect(xAt(1, [0.25, 0.75])).toBeCloseTo(0.75, 12)
    // saved at x 0.5 in [0.05,0.95] -> u 0.5 -> x 0.5 in [0.25,0.75]
    const s = village()
    const one = toSnapshot({ ...s, residents: [{ ...s.residents[0], x: 0.5 }] }, RANGE, 0)
    expect(one.residents[0].u).toBeCloseTo(0.5, 12)
    expect(fromSnapshot(one, [0.25, 0.75]).residents[0].x).toBeCloseTo(0.5, 12)
  })

  it('a collapsed range gives u 0 and puts everyone at its low end', () => {
    const s = village()
    const snap = toSnapshot(s, [0.4, 0.4], 0)
    expect(snap.residents.every((r) => r.u === 0)).toBe(true)
    expect(fromSnapshot(snap, [0.4, 0.4]).residents.every((r) => r.x === 0.4)).toBe(true)
  })
})

describe('round trip', () => {
  it('survives toSnapshot -> JSON -> parseSnapshot -> fromSnapshot', () => {
    const before = village()
    const parsed = parseSnapshot(rawOf(before), catalog)
    expect(parsed).not.toBeNull()
    const after = fromSnapshot(parsed!, RANGE)

    expect(after.residents).toHaveLength(3)
    after.residents.forEach((r, i) => {
      const o = before.residents[i]
      expect(r.id).toBe(o.id)
      expect(r.species).toBe(o.species)
      expect(r.variant).toBe(o.variant)
      expect(r.scale).toBe(o.scale)
      expect(r.lane).toBe(o.lane)
      expect(Math.abs(r.x - o.x)).toBeLessThan(1e-9)
      expect(after.minds[r.id].traits).toEqual(before.minds[r.id].traits)
      expect(after.minds[r.id].needs).toEqual(before.minds[r.id].needs)
      expect(after.minds[r.id].iconShown.size).toBe(0)
      // runtime state: a fresh idle resident
      expect(r.state).toBe('idle')
      expect(r.stateT).toBe(6000)
      expect(r.history).toEqual([])
      for (const key of ['errand', 'hidden', 'duetId', 'targetId', 'targetX'] as const)
        expect(r).not.toHaveProperty(key)
    })

    expect(after.home.inventory).toEqual(before.home.inventory)
    expect(after.home.artifacts).toEqual(before.home.artifacts)
    expect(after.home.unlockedSkins).toEqual(before.home.unlockedSkins)
    expect(after.home.skins).toEqual(before.home.skins)
    expect(after.home.pettedAt).toEqual(before.home.pettedAt)
    expect(after.home.seed).toBe(before.home.seed)
    expect(after.home.joins).toBe(before.home.joins)
    expect(after.home.heartAt).toEqual(before.home.heartAt)

    const [a, b, c] = before.residents.map((r) => r.id)
    expect(after.relations.snapshot()).toEqual(before.relations.snapshot())
    expect(after.relations.get(a, b)).toBeCloseTo(0.4, 12)
    expect(after.relations.get(b, c)).toBeCloseTo(-0.3, 12)
    expect([...after.met].sort()).toEqual([...before.met].sort())
    expect(after.simMs).toBe(before.simMs)

    expect(after.duets).toEqual([])
    expect(after.lastDuetAt).toEqual({})
    expect(after.avoidUntil).toEqual({})
    expect(after.quarrelAt).toEqual({})
  })
})

describe('migrate', () => {
  it('passes v 1 through and refuses everything else', () => {
    const v1 = { v: 1, x: 1 }
    expect(migrate(v1)).toBe(v1)
    expect(migrate({ v: 2 })).toBeNull()
    expect(migrate({ v: 0 })).toBeNull()
    expect(migrate({})).toBeNull()
    expect(migrate(null)).toBeNull()
    expect(migrate('1')).toBeNull()
    expect(migrate([1])).toBeNull()
  })
})

describe('parseSnapshot: rejects', () => {
  it('text that is not a village', () => {
    expect(parseSnapshot('not json', catalog)).toBeNull()
    expect(parseSnapshot('{}', catalog)).toBeNull()
    expect(parseSnapshot('null', catalog)).toBeNull()
    expect(parseSnapshot('[]', catalog)).toBeNull()
    expect(parseSnapshot('7', catalog)).toBeNull()
    expect(edited((o) => (o.v = 2))).toBeNull()
  })

  it('a text over MAX_RAW', () => {
    const pad = ' '.repeat(MAX_RAW)
    expect(parseSnapshot(rawOf(village()) + pad, catalog)).toBeNull()
    expect(parseSnapshot(rawOf(village()), catalog)).not.toBeNull()
  })

  it('bad resources', () => {
    for (const bad of [-1, 1.5, null, 'x', Number.MAX_VALUE])
      expect(edited((o) => (o.inventory.acorn = bad))).toBeNull()
    expect(edited((o) => delete o.inventory.heart)).toBeNull()
    expect(edited((o) => delete o.inventory)).toBeNull()
    // NaN has no JSON form: it arrives as null
    expect(
      parseSnapshot(rawOf(village()).replace('"acorn":', '"acorn":NaN,"x":'), catalog),
    ).toBeNull()
  })

  it('no residents left', () => {
    expect(edited((o) => (o.residents = []))).toBeNull()
    expect(edited((o) => (o.residents = 'x'))).toBeNull()
    expect(edited((o) => o.residents.forEach((r: any) => (r.species = 'dragon')))).toBeNull()
  })

  it('bad seed, joins or simMs', () => {
    expect(edited((o) => (o.seed = 1.5))).toBeNull()
    expect(edited((o) => (o.seed = 'a'))).toBeNull()
    expect(edited((o) => (o.joins = -1))).toBeNull()
    expect(edited((o) => (o.joins = 0.5))).toBeNull()
    expect(edited((o) => (o.simMs = -3))).toBeNull()
    expect(edited((o) => delete o.simMs)).toBeNull()
    expect(edited((o) => (o.artifacts = {}))).toBeNull()
    expect(edited((o) => (o.unlockedSkins = 'flower'))).toBeNull()
    expect(edited((o) => (o.relations = 3))).toBeNull()
    expect(edited((o) => (o.met = 3))).toBeNull()
  })
})

describe('parseSnapshot: keeps the rest', () => {
  it('a bad savedAt keeps the village and sets savedAt to NaN', () => {
    for (const bad of [undefined, null, 'x', Infinity])
      expect(edited((o) => (o.savedAt = bad))?.savedAt).toBeNaN()
    expect(edited((o) => (o.savedAt = 5))?.savedAt).toBe(5)
  })

  it('drops residents of an unknown species and everything pointing at them', () => {
    const snap = edited((o) => (o.residents[1].species = 'dragon'))!
    const gone = village().residents[1].id
    expect(snap.residents.map((r) => r.id)).not.toContain(gone)
    expect(snap.residents).toHaveLength(2)
    expect(snap.relations).toEqual([])
    expect(snap.met).toEqual([])
  })

  it('drops residents of an unknown variant, and null when none is known', () => {
    const snap = edited((o) => (o.residents[1].variant = 'no|such|variant'))!
    const gone = village().residents[1].id
    expect(snap.residents.map((r) => r.id)).not.toContain(gone)
    expect(snap.residents).toHaveLength(2)
    expect(snap.relations).toEqual([])
    expect(edited((o) => o.residents.forEach((r: any) => (r.variant = 'x')))).toBeNull()
    // a variant of another species does not count
    expect(edited((o) => (o.residents[0].variant = ''))?.residents).toHaveLength(2)
  })

  it('keeps only the first MAX_SAVED_RESIDENTS residents', () => {
    const snap = edited((o) => {
      const base = o.residents[0]
      for (let n = 0; n < 70; n++) o.residents.push({ ...base, id: `extra-${n}` })
      o.relations = [
        [pairKey('extra-0', 'extra-69'), 0.5],
        [pairKey('extra-0', 'extra-1'), 0.5],
      ]
      o.met = [pairKey('extra-0', 'extra-69')]
    })!
    expect(MAX_SAVED_RESIDENTS).toBe(64)
    expect(snap.residents).toHaveLength(64)
    expect(snap.residents[63].id).toBe('extra-60')
    expect(snap.relations).toEqual([[pairKey('extra-0', 'extra-1'), 0.5]])
    expect(snap.met).toEqual([])
  })

  it('drops a repeated resident id (the later one) and unusable ids', () => {
    const snap = edited((o) => {
      o.residents[1].id = o.residents[0].id
      o.residents[2].id = 'a|b'
    })!
    expect(snap.residents).toHaveLength(1)
    expect(edited((o) => (o.residents[1].id = ''))?.residents).toHaveLength(2)
    expect(edited((o) => (o.residents[1].id = 7))?.residents).toHaveLength(2)
  })

  it('drops residents with a broken body', () => {
    expect(edited((o) => (o.residents[0].lane = 3))?.residents).toHaveLength(2)
    expect(edited((o) => (o.residents[0].scale = 0))?.residents).toHaveLength(2)
    expect(edited((o) => (o.residents[0].u = 'x'))?.residents).toHaveLength(2)
    expect(edited((o) => (o.residents[0].traits = ['calm', 'nope']))?.residents).toHaveLength(2)
    expect(edited((o) => (o.residents[0].traits = ['calm']))?.residents).toHaveLength(2)
    expect(edited((o) => (o.residents[0].variant = 4))?.residents).toHaveLength(2)
    expect(edited((o) => (o.residents[0].needs = null))?.residents).toHaveLength(2)
    expect(edited((o) => (o.residents[0].needs.hunger = 'x'))?.residents).toHaveLength(2)
    expect(edited((o) => (o.residents[0] = 5))?.residents).toHaveLength(2)
  })

  it('clamps u and needs into 0..1', () => {
    const snap = edited((o) => {
      o.residents[0].u = 7
      o.residents[1].u = -2
      o.residents[0].needs = { hunger: 5, sleepy: -1, bored: 0.3, lonely: 1 }
    })!
    expect(snap.residents[0].u).toBe(1)
    expect(snap.residents[1].u).toBe(0)
    expect(snap.residents[0].needs).toEqual({ hunger: 1, sleepy: 0, bored: 0.3, lonely: 1 })
  })

  it('drops unknown skin ids from unlockedSkins and from residents', () => {
    const snap = edited((o) => {
      o.unlockedSkins = ['flower', 'cape', 'flower', 7]
      o.residents[0].skins = { head: 'cape', neck: 'scarf', back: 5, extra: 'flower' }
    })!
    expect(snap.unlockedSkins).toEqual(['flower'])
    expect(snap.residents[0].skins).toEqual({ neck: 'scarf' })
    expect(edited((o) => (o.residents[0].skins = 'x'))?.residents[0].skins).toEqual({})
  })

  it('drops unknown kinds, bad slots, a second building on one slot and bad numbers', () => {
    const snap = edited((o) => {
      o.artifacts = [
        { kind: 'den', lane: 0, i: 0, stage: 1, spent: 5 },
        { kind: 'castle', lane: 0, i: 1, spent: 1 },
        { kind: 'tree', lane: 0, i: 5, spent: 1 },
        { kind: 'tree', lane: 3, i: 0, spent: 1 },
        { kind: 'tree', lane: 1, i: 1.5, spent: 1 },
        { kind: 'bench', lane: 0, i: 0, spent: 8 },
        { kind: 'den', lane: 1, i: 0, stage: 4, spent: 5 },
        { kind: 'den', lane: 1, i: 1, stage: 1.5, spent: 5 },
        { kind: 'den', lane: 1, i: 2, spent: 5 },
        { kind: 'tree', lane: 1, i: 3, spent: -1 },
        { kind: 'tree', lane: 1, i: 4, spent: 1.5 },
        { kind: 'tree', lane: 2, i: 0, spent: 3, stock: -1 },
        { kind: 'tree', lane: 2, i: 1, spent: 3, stock: 'x' },
        { kind: 'tree', lane: 2, i: 2, spent: 3, stock: 2.5 },
        { kind: 'bench', lane: 2, i: 3, spent: 8, stage: 9 },
        7,
        null,
      ]
    })!
    expect(snap.artifacts).toEqual([
      { kind: 'den', lane: 0, i: 0, stage: 1, spent: 5 },
      { kind: 'tree', lane: 2, i: 2, stock: 2.5, spent: 3 },
      { kind: 'bench', lane: 2, i: 3, spent: 8 },
    ])
  })

  it('clamps resident scale and building stock instead of rejecting', () => {
    const snap = edited((o) => {
      o.residents[0].scale = 1e300
      o.residents[1].scale = 0.001
      o.artifacts = [{ kind: 'tree', lane: 2, i: 0, spent: 3, stock: 1e9 }]
    })!
    expect(snap.residents[0].scale).toBe(MAX_SCALE)
    expect(snap.residents[1].scale).toBe(MIN_SCALE)
    expect(snap.artifacts[0].stock).toBe(MAX_STOCK)
    expect(MAX_SCALE).toBe(4)
    expect(MIN_SCALE).toBe(0.25)
  })

  it('drops relations and met that are bad, repeated or point at nobody', () => {
    const [a, b, c] = village().residents.map((r) => r.id)
    const ab = pairKey(a, b)
    const snap = edited((o) => {
      o.relations = [
        [ab, 0.5],
        [ab, -0.5],
        [pairKey(b, c), 'x'],
        [pairKey(a, c), Infinity],
        [pairKey(a, 'ghost'), 0.5],
        [`${b}|${a}`, 0.2],
        ['nopipe', 0.2],
        [`${a}|${a}`, 0.2],
        [pairKey(a, c), 7],
        ['__proto__|x', 1],
        [ab],
        'x',
      ]
      o.met = [ab, ab, pairKey(a, 'ghost'), `${b}|${a}`, 4, '__proto__']
    })!
    expect(snap.relations).toEqual([
      [ab, 0.5],
      [pairKey(a, c), 1],
    ])
    expect(snap.met).toEqual([ab])
  })

  it('keeps pettedAt only when it is a finite number', () => {
    const snap = edited((o) => {
      o.residents[0].pettedAt = 'x'
      o.residents[1].pettedAt = 12
    })!
    expect(snap.residents[0].pettedAt).toBeUndefined()
    expect(snap.residents[1].pettedAt).toBe(12)
  })
})

describe('parseSnapshot: hostile keys', () => {
  it('a "__proto__" key does not change Object.prototype nor reach the state', () => {
    const polluted = '{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":2}},'
    const text = rawOf(village()).replace('{', polluted)
    const snap = parseSnapshot(text, catalog)
    expect(snap).not.toBeNull()
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(Object.keys(snap!)).not.toContain('__proto__')
    expect(snap).not.toHaveProperty('polluted')
    fromSnapshot(snap!, RANGE)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('residents with prototype-ish ids are dropped, never used as keys', () => {
    for (const id of ['__proto__', 'constructor', 'prototype']) {
      const snap = edited((o) => {
        o.residents[1].id = id
        o.residents[1].skins = { head: 'flower' }
        o.residents[1].pettedAt = 5
      })!
      expect(snap.residents.map((r) => r.id)).not.toContain(id)
      const state = fromSnapshot(snap, RANGE)
      expect(Object.getPrototypeOf(state.minds)).toBe(Object.prototype)
      expect(Object.keys(state.home.skins)).not.toContain(id)
    }
  })
})

describe('fixtures/v1.json', () => {
  // This file is a v1 save as written by toSnapshot. It is never edited: it is what old saves look like.
  const raw = readFileSync(new URL('./fixtures/v1.json', import.meta.url), 'utf8')

  it('still parses and keeps its residents and buildings', () => {
    const snap = parseSnapshot(raw, catalog)
    expect(snap).not.toBeNull()
    expect(snap!.residents).toHaveLength(3)
    expect(snap!.artifacts).toHaveLength(4)
    const state = fromSnapshot(snap!, RANGE)
    expect(state.residents).toHaveLength(3)
    expect(state.home.artifacts).toHaveLength(4)
  })
})

describe('the pair-heart cooldown survives a reload', () => {
  const HOUR = 3_600_000
  const RULES = { ...R, heart: { ...R.heart, pairEveryMs: 72 * HOUR } }
  const reopen = (s: VillageState, awayMs: number): VillageState => {
    const parsed = parseSnapshot(rawOf(s), catalog)!
    return applyOffline(fromSnapshot(parsed, RANGE), awayMs, RULES, mulberry32(1)).state
  }
  const key = (s: VillageState): string => pairKey(s.residents[0].id, s.residents[1].id)
  const heartedTenHoursAgo = (): VillageState => {
    const s = village()
    s.home = {
      ...s.home,
      heartAt: { [pairKey(s.residents[0].id, s.residents[1].id)]: s.simMs - 10 * HOUR },
    }
    return s
  }

  it('saves the age of the last pair heart, not a sim timestamp', () => {
    const s = heartedTenHoursAgo()
    expect(snapOf(s).heartAge).toEqual([[key(s), 10 * HOUR]])
  })

  it('a pair inside the cooldown earns no heart right after a reload', () => {
    const s = reopen(heartedTenHoursAgo(), 0)
    expect(duetHeart(s.home, key(s), s.simMs, RULES)).toBeUndefined()
  })

  it('time away counts: 10 h + 20 h away leaves 42 h, 10 h + 63 h away has none left', () => {
    const s = reopen(heartedTenHoursAgo(), 20 * HOUR)
    expect(RULES.heart.pairEveryMs - (s.simMs - s.home.heartAt[key(s)])).toBe(42 * HOUR)
    expect(duetHeart(s.home, key(s), s.simMs, RULES)).toBeUndefined()
    const late = reopen(heartedTenHoursAgo(), 63 * HOUR)
    expect(duetHeart(late.home, key(late), late.simMs, RULES)?.inventory.heart).toBe(
      late.home.inventory.heart + 1,
    )
  })

  it('a save without the field loads with empty cooldowns, as before', () => {
    const o = JSON.parse(rawOf(heartedTenHoursAgo())) as Record<string, unknown>
    delete o.heartAge
    expect(fromSnapshot(parse(o)!, RANGE).home.heartAt).toEqual({})
  })

  it('drops hostile entries and never throws', () => {
    const s = heartedTenHoursAgo()
    const good = [key(s), 5]
    const bad: unknown[] = [
      [key(s), -1],
      [key(s), 'x'],
      [key(s), null],
      ['a|b', 1],
      ['__proto__', 1],
      [`${s.residents[1].id}|${s.residents[0].id}`, 1],
      [`${s.residents[0].id}|${s.residents[0].id}`, 1],
      [`${s.residents[0].id}|ghost`, 1],
      [1, 1],
      'junk',
      [key(s)],
      null,
    ]
    expect(edited((o) => (o.heartAge = [...bad, good]))?.heartAge).toEqual([[key(s), 5]])
    for (const v of [null, 7, 'x', {}, true])
      expect(edited((o) => (o.heartAge = v))?.heartAge).toEqual([])
  })
})

describe('followSnapshot', () => {
  /** What the wallpaper runs: the loaded village, then live states the save never holds. */
  function live(): VillageState {
    const s = fromSnapshot(snapOf(village()), RANGE)
    s.simMs = 5_000_000
    s.home.heartAt = { kept: 42 }
    s.residents = s.residents.map((r, i) =>
      i < 2 ? { ...r, x: 0.9, state: 'walk', targetX: 0.95, stateT: 777 } : r,
    )
    return s
  }
  /** The play tab's newer save of the same village, changed by `fn`. */
  const saved = (fn: (s: VillageState) => VillageState = (s) => s): VillageSnapshot =>
    snapOf(fn(village()))
  const withHome = (s: VillageState, home: Partial<VillageState['home']>): VillageState => ({
    ...s,
    home: { ...s.home, ...home },
  })
  const errandTo = (s: VillageState, i: number, r: Partial<Resident>): VillageState => {
    s.residents = s.residents.map((x, n) => (n === i ? { ...x, ...r } : x))
    return s
  }

  it('keeps walking residents where they are and takes the saved inventory and buildings', () => {
    const cur = live()
    const snap = saved((s) => {
      const built = build(s.home, 'tree', { lane: 2, i: 1 }, R)
      if (typeof built === 'string') throw new Error(built)
      return withHome(s, { ...built, inventory: { acorn: 3, glint: 4, heart: 5 } })
    })
    const next = followSnapshot(cur, snap, RANGE)!
    expect(next.residents.slice(0, 2)).toEqual(cur.residents.slice(0, 2))
    expect(next.residents[0]).toMatchObject({ x: 0.9, state: 'walk', targetX: 0.95 })
    expect(next.home.inventory).toEqual({ acorn: 3, glint: 4, heart: 5 })
    expect(next.home.artifacts).toEqual(snap.artifacts)
    expect(next.simMs).toBe(5_000_000)
  })

  it('adds a resident the save has with its mind', () => {
    const cur = live()
    const snap = saved()
    const last = snap.residents[2]
    snap.residents.push({ ...last, id: 'newcomer', lane: 0, traits: ['dreamer', 'timid'] })
    const next = followSnapshot(cur, snap, RANGE)!
    expect(next.residents).toHaveLength(cur.residents.length + 1)
    const added = next.residents.at(-1)!
    expect(added.id).toBe(snap.residents.at(-1)!.id)
    expect(next.minds[added.id]?.traits).toEqual(snap.residents.at(-1)!.traits)
  })

  it('gives up (null) on another seed, another first resident or fewer residents', () => {
    const cur = live()
    expect(followSnapshot(cur, { ...saved(), seed: saved().seed + 1 }, RANGE)).toBeNull()
    const snap = saved()
    snap.residents[0] = { ...snap.residents[0], id: 'someone-else' }
    expect(followSnapshot(cur, snap, RANGE)).toBeNull()
    const fewer = saved()
    fewer.residents = fewer.residents.slice(0, 2)
    expect(followSnapshot(cur, fewer, RANGE)).toBeNull()
  })

  it('sends residents bound for a building the save removed or moved back to idle', () => {
    const cur = live()
    errandTo(cur, 0, { state: 'errand', errand: { act: 'gather', at: { lane: 1, i: 2 } } })
    errandTo(cur, 1, {
      state: 'sleep',
      hidden: true,
      errand: { act: 'sleep', at: { lane: 0, i: 0 } },
    })
    errandTo(cur, 2, { state: 'errand', errand: { act: 'peek', at: { lane: 0, i: 3 } } })
    const snap = saved((s) =>
      withHome(s, {
        artifacts: s.home.artifacts
          .filter((a) => a.kind !== 'tree' && a.kind !== 'den')
          .map((a) => (a.kind === 'well' ? { ...a, i: 1 } : a)),
      }),
    )
    const next = followSnapshot(cur, snap, RANGE)!
    for (const r of next.residents) {
      expect(r.state).toBe('idle')
      expect(r.errand).toBeUndefined()
      expect(r.hidden).toBeUndefined()
    }
  })

  it('leaves residents bound for a building that is still there alone', () => {
    const cur = live()
    const errand = { act: 'gather' as const, at: { lane: 1 as const, i: 2 } }
    errandTo(cur, 0, { state: 'errand', errand })
    expect(followSnapshot(cur, saved(), RANGE)!.residents[0]).toMatchObject({
      state: 'errand',
      errand,
    })
  })

  it('takes the saved petting times, relations and met', () => {
    const cur = live()
    const snap = saved((s) => {
      s.relations.add(s.residents[0].id, s.residents[2].id, 0.7)
      return withHome(s, { pettedAt: { [s.residents[2].id]: SAVED_AT - 1 } })
    })
    const next = followSnapshot(cur, snap, RANGE)!
    expect(next.home.pettedAt).toEqual({ [snap.residents[2].id]: SAVED_AT - 1 })
    expect(next.relations.snapshot()).toEqual(Object.fromEntries(snap.relations))
    expect([...next.met]).toEqual(snap.met)
  })

  it('takes the saved needs and size of kept residents, but not where they are or what they do', () => {
    const cur = live()
    const snap = saved()
    const needs = { hunger: 0.11, sleepy: 0.22, bored: 0.33, lonely: 0.44 }
    snap.residents[0] = { ...snap.residents[0], needs, scale: 1.7 }
    const next = followSnapshot(cur, snap, RANGE)!
    const id = cur.residents[0].id
    expect(next.minds[id].needs).toEqual(needs)
    expect(next.minds[id].traits).toEqual(cur.minds[id].traits)
    expect(next.residents[0]).toEqual({ ...cur.residents[0], scale: 1.7 })
  })

  describe('pair-heart cooldowns', () => {
    const HOUR = 3_600_000
    const RULES = { ...R, heart: { ...R.heart, pairEveryMs: 72 * HOUR } }
    const ids = (s: { residents: { id: string }[] }): string[] => s.residents.map((r) => r.id)
    /** The save, with the pair a|b hearted `agoH` hours before it was made (or not at all). */
    const savedHeart = (agoH?: number): VillageSnapshot =>
      saved((s) => {
        const [a, b] = ids(s)
        const heartAt = agoH === undefined ? {} : { [pairKey(a, b)]: s.simMs - agoH * HOUR }
        return withHome(s, { heartAt })
      })
    const follower = (heartAt: (k: string, c: string) => Record<string, number>): VillageState => {
      const cur = live()
      const [a, b, c] = ids(cur)
      cur.home.heartAt = heartAt(pairKey(a, b), pairKey(a, c))
      return cur
    }

    it('a pair only the save knows waits out the saved remaining time on the follower clock', () => {
      const cur = follower(() => ({}))
      const k = pairKey(...(ids(cur).slice(0, 2) as [string, string]))
      const next = followSnapshot(cur, savedHeart(10), RANGE)!
      expect(next.home.heartAt[k]).toBe(cur.simMs - 10 * HOUR)
      expect(duetHeart(next.home, k, next.simMs, RULES)).toBeUndefined()
      expect(duetHeart(next.home, k, next.simMs + 62 * HOUR - 1, RULES)).toBeUndefined()
      expect(duetHeart(next.home, k, next.simMs + 62 * HOUR, RULES)).toBeDefined()
    })

    it('a pair both know takes the save age, whichever heart is more recent', () => {
      const t = live().simMs
      const mine = followSnapshot(
        follower((k) => ({ [k]: t - HOUR })),
        savedHeart(10),
        RANGE,
      )!
      const theirs = followSnapshot(
        follower((k) => ({ [k]: t - 20 * HOUR })),
        savedHeart(10),
        RANGE,
      )!
      const k = pairKey(...(ids(mine).slice(0, 2) as [string, string]))
      expect(mine.home.heartAt[k]).toBe(t - 10 * HOUR)
      expect(theirs.home.heartAt[k]).toBe(t - 10 * HOUR)
    })

    it('a frozen background tab drops its stale cooldowns for the save ones', () => {
      // Tab A froze with a|b and a|c just hearted; tab B played on for days and saved a|b only
      // 10 h ago and a|c long enough ago that it left the save. A must not bring either back.
      const t = live().simMs
      const cur = follower((ab, ac) => ({ [ab]: t - HOUR, [ac]: t - HOUR }))
      const next = followSnapshot(cur, savedHeart(10), RANGE)!
      const [a, b] = ids(next)
      expect(next.home.heartAt).toEqual({ [pairKey(a, b)]: t - 10 * HOUR })
    })

    it('a pair only the follower knows is dropped', () => {
      const cur = follower((_k, ac) => ({ [ac]: 42 }))
      expect(followSnapshot(cur, savedHeart(), RANGE)!.home.heartAt).toEqual({})
    })

    it('the follower writes only the save cooldowns back when it saves', () => {
      const cur = follower((_k, ac) => ({ [ac]: live().simMs - 5 * HOUR }))
      const next = followSnapshot(cur, savedHeart(10), RANGE)!
      const [a, b] = ids(next)
      expect(Object.fromEntries(snapOf(next).heartAge)).toEqual({ [pairKey(a, b)]: 10 * HOUR })
    })
  })
})

const T0 = 1_780_000_000_000
const STORY: StoryState = {
  chapter: 3,
  relics: ['rusty-spoon', 'calendar', 'coin'],
  ch2At: 1_699_000_000_000,
  ch2Season: 'autumn',
  peak: 7,
  firsts: { beast: true, human: false },
  unseen: 2,
}
const fixture = (name: string): any =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))
const withStory = (story: unknown): string => JSON.stringify({ ...fixture('v1.json'), story })

describe('story in the save', () => {
  it('round-trips', () => {
    const s = { ...createHomeVillage(11, input, R), story: STORY }
    const snap = parseSnapshot(JSON.stringify(toSnapshot(s, RANGE, SAVED_AT)), catalog)!
    expect(snap.story).toEqual(STORY)
    expect(fromSnapshot(snap, RANGE).story).toEqual(STORY)
  })
  it('no story, no key', () => {
    const bare = toSnapshot(createHomeVillage(11, input, R), RANGE, SAVED_AT)
    expect(Object.hasOwn(bare, 'story')).toBe(false)
    expect(Object.hasOwn(parseSnapshot(JSON.stringify(bare), catalog)!, 'story')).toBe(false)
  })
  it('the M2c fixture has no story and derives chapter 2 from its den and well', () => {
    const snap = parseSnapshot(JSON.stringify(fixture('v1.json')), catalog)!
    expect(snap.story).toBeUndefined()
    expect(ensureStory(fromSnapshot(snap, RANGE), { now: T0, season: 'spring' }).story).toEqual({
      chapter: 2,
      relics: ['rusty-spoon'],
      ch2At: T0,
      ch2Season: 'spring',
      peak: 5,
      firsts: { beast: false, human: false },
      unseen: 1,
    })
  })
  it('v1-story.json keeps its story', () =>
    expect(parseSnapshot(JSON.stringify(fixture('v1-story.json')), catalog)!.story).toEqual(
      fixture('v1-story.json').story,
    ))
  it.each([
    ['chapter 5', { ...STORY, chapter: 5 }],
    ['chapter 1.5', { ...STORY, chapter: 1.5 }],
    ['chapter as text', { ...STORY, chapter: '2' }],
    ['negative peak', { ...STORY, peak: -1 }],
    ['peak null', { ...STORY, peak: null }],
    ['unseen 1e300', { ...STORY, unseen: 1e300 }],
    ['firsts not boolean', { ...STORY, firsts: { beast: 1, human: false } }],
    ['negative ch2At', { ...STORY, ch2At: -5 }],
    ['unknown season', { ...STORY, ch2Season: 'monsoon' }],
    ['chapter 2 without ch2At', { ...STORY, chapter: 2, ch2At: undefined }],
    ['not an object', 'x'],
    ['ch2Season null', { ...STORY, ch2Season: null }],
    ['ch2At null', { ...STORY, ch2At: null }],
    ['firsts a list', { ...STORY, firsts: [true, false] }],
    ['firsts as text', { ...STORY, firsts: 'beast' }],
    [
      'firsts with only an own __proto__',
      { ...STORY, firsts: JSON.parse('{"__proto__":{"beast":true,"human":true}}') },
    ],
  ])('drops a broken story: %s', (_, story) =>
    expect(parseSnapshot(withStory(story), catalog)!.story).toBeUndefined(),
  )
  it('drops unknown and repeated relic ids and clamps unseen', () =>
    expect(
      parseSnapshot(
        withStory({ ...STORY, relics: ['coin', 'nope', 'coin', 'keys'], unseen: 9 }),
        catalog,
      )!.story,
    ).toMatchObject({ relics: ['coin', 'keys'], unseen: 2 }))
  it('an own __proto__ key in the story is left out of a clean result', () => {
    const story = { ...JSON.parse('{"__proto__":{"chapter":4,"polluted":true}}'), ...STORY }
    const raw = withStory(story)
    expect(raw).toContain('"__proto__"')
    const got = parseSnapshot(raw, catalog)!.story!
    expect(got).toEqual(STORY)
    expect(Object.hasOwn(got, '__proto__')).toBe(false)
    expect(Object.getPrototypeOf(got)).toBe(Object.prototype)
    expect((got as unknown as Record<string, unknown>).polluted).toBeUndefined()
  })
  it('relics that are not a list become empty', () =>
    expect(parseSnapshot(withStory({ ...STORY, relics: 'coin' }), catalog)!.story!.relics).toEqual(
      [],
    ))
  it('a full M2c village keeps every resident and still refuses invites (Review Focus 2)', () => {
    const full = fullVillage(1, R) // tests/unit/economy/harness.ts
    const snap = parseSnapshot(JSON.stringify(toSnapshot(full, RANGE, SAVED_AT)), catalog)!
    const back = ensureStory(fromSnapshot(snap, RANGE), { now: T0, season: 'spring' })
    expect(back.residents.map((r) => r.id)).toEqual(full.residents.map((r) => r.id))
    expect(back.story).toMatchObject({ chapter: 2, relics: ['rusty-spoon'] })
    expect(back.story!.firsts).toEqual({
      beast: full.residents.some((r) => isBeast(r.species)),
      human: full.residents.some((r) => r.species === 'human'),
    })
    expect(
      invite(
        { ...back, home: { ...back.home, inventory: { acorn: 0, glint: 0, heart: 999 } } },
        input,
        env,
        R,
      ),
    ).toBe('capacity')
  })
})

describe('following a save keeps the save as the truth (spec 9)', () => {
  const CLOCK = { now: T0, season: 'spring' as const }
  const mine = (): VillageState => ({
    ...village(),
    story: { ...STORY, relics: ['rusty-spoon'], unseen: 0 },
  })
  it('an in-place follow takes the saved story, not ours', () => {
    const cur = mine()
    const next = followSnapshot(cur, toSnapshot({ ...cur, story: STORY }, RANGE, SAVED_AT), RANGE)!
    expect(next.residents.map((r) => r.id)).toEqual(cur.residents.map((r) => r.id)) // in place
    expect(next.story).toEqual(STORY)
    expect(next.story).not.toBe(STORY)
  })
  it('a save without a story drops ours and derives it the way a load does', () => {
    const cur = mine()
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- drops the key
    const { story: _, ...rest } = toSnapshot(cur, RANGE, SAVED_AT)
    const bare = parseSnapshot(JSON.stringify(rest), catalog)!
    const next = followSnapshot(cur, bare, RANGE)!
    expect(Object.hasOwn(next, 'story')).toBe(false)
    expect(ensureStory(next, CLOCK).story).toEqual(
      ensureStory(fromSnapshot(bare, RANGE), CLOCK).story,
    )
  })
  it('a follow does not carry the hush', () => {
    const cur = { ...village(), hush: { id: 'raccoon-1', until: 99_999 } }
    const next = followSnapshot(cur, toSnapshot(cur, RANGE, SAVED_AT), RANGE)!
    expect(Object.hasOwn(next, 'hush')).toBe(false)
  })
})
