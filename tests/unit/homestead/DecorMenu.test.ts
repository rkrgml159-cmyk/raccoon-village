import { describe, expect, it } from 'vitest'
import { BEHAVIOR_TRAITS, RIGS, SPECIES } from '@domain/sprites/catalog'
import { allVariants } from '@domain/sprites/SpriteRegistry'
import { resolveVariant } from '@domain/sprites/Palette'
import { profileFor } from '@domain/resident/UtilityAI'
import type { Artifact, SkinSlot } from '@domain/homestead/Homestead'
import { slotX, type SlotRef } from '@domain/homestead/Slots'
import { validateSkin, type SkinDef } from '@domain/skins/Skins'
import { createHomeVillage, type JoinInput } from '@domain/village/Joining'
import type { SimEnv, VillageState } from '@domain/village/Simulation'
import {
  applyAction,
  decorReduce,
  menuItems,
  tapOf,
  type ActionCtx,
  type DecorState,
  type DecorTap,
  type MenuItem,
} from '@domain/homestead/DecorMenu'
import { ARTIFACT_KINDS } from '@domain/economy/Rules'
import { deriveStory } from '@domain/story/Story'
import { TEST_RULES as R } from '../economy/fixtures'

const RANGE = [0.05, 0.95] as const
const join: JoinInput = {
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

const SLOT_OF: Record<string, SkinSlot> = {
  flower: 'head',
  ribbon: 'neck',
  scarf: 'neck',
  sunglasses: 'head',
  hardhat: 'head',
  candy: 'hand',
  handlamp: 'hand',
  backpack: 'back',
}
const skins: Record<string, SkinDef> = Object.fromEntries(
  Object.entries(SLOT_OF).map(([id, slot]) => [
    id,
    validateSkin(
      {
        id,
        slot,
        anchor: 'head',
        layer: 'above',
        rows: ['p'],
        colors: { p: '#ff88aa' },
        rigs: Object.fromEntries(Object.keys(RIGS).map((r) => [r, { offset: [0, 0] }])),
      },
      RIGS,
    ),
  ]),
)
const ctx: ActionCtx = { rules: R, join, env, skins }

const at = (lane: 0 | 1 | 2, i: number): SlotRef => ({ lane, i })
const den = (i: number, stage = 1): Artifact => ({ kind: 'den', lane: 0, i, stage, spent: 5 })

function village(
  over: { acorn?: number; glint?: number; heart?: number; artifacts?: Artifact[] } = {},
): VillageState {
  const s = createHomeVillage(3, join, R)
  const inv = s.home.inventory
  return {
    ...s,
    home: {
      ...s.home,
      artifacts: over.artifacts ?? [],
      inventory: {
        acorn: over.acorn ?? inv.acorn,
        glint: over.glint ?? inv.glint,
        heart: over.heart ?? inv.heart,
      },
    },
  }
}

const find = (items: MenuItem[], key: string): MenuItem => {
  const it = items.find((i) => i.key === key)
  if (!it) throw new Error(`no item ${key}`)
  return it
}
const keys = (items: MenuItem[]): string[] => items.map((i) => i.key)
const step = (s: DecorState, tap: DecorTap, items: MenuItem[] = []) => decorReduce(s, tap, items)

describe('decorReduce: mode toggle', () => {
  it('button toggles off <-> on', () => {
    const on = step({ mode: 'off' }, { t: 'button' })
    expect(on).toEqual({ state: { mode: 'on' } })
    expect(step(on.state, { t: 'button' }).state).toEqual({ mode: 'off' })
  })

  it('off ignores everything but the button', () => {
    const off: DecorState = { mode: 'off' }
    const taps: DecorTap[] = [
      { t: 'slot', at: at(0, 0) },
      { t: 'artifact', at: at(0, 0) },
      { t: 'resident', id: 'raccoon-1' },
      { t: 'item', key: 'den' },
      { t: 'outside' },
      { t: 'esc' },
    ]
    for (const tap of taps) expect(step(off, tap)).toEqual({ state: off })
  })

  it('on: empty slot, artifact and resident open their rows', () => {
    const on: DecorState = { mode: 'on' }
    expect(step(on, { t: 'slot', at: at(1, 2) }).state).toEqual({ mode: 'build', at: at(1, 2) })
    expect(step(on, { t: 'artifact', at: at(0, 1) }).state).toEqual({
      mode: 'artifact',
      at: at(0, 1),
    })
    expect(step(on, { t: 'resident', id: 'raccoon-1' }).state).toEqual({
      mode: 'resident',
      id: 'raccoon-1',
    })
    expect(step(on, { t: 'item', key: 'den' }).state).toEqual(on)
  })

  it('esc and outside close a row, then leave the mode', () => {
    const rows: DecorState[] = [
      { mode: 'build', at: at(0, 0) },
      { mode: 'artifact', at: at(0, 0) },
      { mode: 'move', at: at(0, 0) },
      { mode: 'resident', id: 'raccoon-1' },
    ]
    for (const row of rows) {
      for (const t of ['esc', 'outside'] as const) {
        expect(step(row, { t }).state).toEqual({ mode: 'on' })
        expect(step({ mode: 'on' }, { t }).state).toEqual({ mode: 'off' })
      }
    }
  })

  it('button inside a row leaves the mode', () => {
    expect(step({ mode: 'build', at: at(0, 0) }, { t: 'button' }).state).toEqual({ mode: 'off' })
  })
})

describe('build row', () => {
  it('lists the six kinds in order with prices; 8 acorns buys den, tree, bench only', () => {
    const items = menuItems({ mode: 'build', at: at(0, 0) }, village(), ctx)
    expect(keys(items)).toEqual([...ARTIFACT_KINDS])
    expect(items.map((i) => i.cost)).toEqual([5, 3, 12, 8, 15, 60])
    expect(items.every((i) => i.resource === 'acorn')).toBe(true)
    expect(items.filter((i) => i.enabled).map((i) => i.key)).toEqual(['den', 'tree', 'bench'])
  })

  it('shows the price of the next copy and disables a kind at its max', () => {
    const trees: Artifact[] = [0, 1, 2].map((i) => ({
      kind: 'tree',
      lane: 0,
      i,
      stock: 0,
      spent: 3,
    }))
    const items = menuItems(
      { mode: 'build', at: at(2, 4) },
      village({ acorn: 99, artifacts: trees }),
      ctx,
    )
    expect(find(items, 'tree')).toMatchObject({ cost: 15, enabled: false })
    expect(find(items, 'den').enabled).toBe(true)
  })

  it('an enabled item emits a build action and closes the row; a dimmed one does nothing', () => {
    const s: DecorState = { mode: 'build', at: at(1, 3) }
    const items = menuItems(s, village(), ctx)
    expect(step(s, { t: 'item', key: 'den' }, items)).toEqual({
      state: { mode: 'on' },
      action: { a: 'build', kind: 'den', at: at(1, 3) },
    })
    expect(step(s, { t: 'item', key: 'well' }, items)).toEqual({ state: s })
    expect(step(s, { t: 'item', key: 'nope' }, items)).toEqual({ state: s })
  })
})

describe('artifact row', () => {
  const tree: Artifact = { kind: 'tree', lane: 0, i: 0, stock: 0, spent: 3 }

  it('a tree offers move and remove', () => {
    const items = menuItems({ mode: 'artifact', at: at(0, 0) }, village({ artifacts: [tree] }), ctx)
    expect(keys(items)).toEqual(['move', 'remove'])
    expect(items.every((i) => i.enabled)).toBe(true)
  })

  it('a stage-1 den adds upgrade (15 acorns) and invite (2 hearts)', () => {
    const v = village({ acorn: 20, heart: 2, artifacts: [den(0)] })
    const items = menuItems({ mode: 'artifact', at: at(0, 0) }, v, ctx)
    expect(keys(items)).toEqual(['move', 'remove', 'upgrade', 'invite'])
    expect(find(items, 'upgrade')).toMatchObject({ cost: 15, resource: 'acorn', enabled: true })
    expect(find(items, 'invite')).toMatchObject({ cost: 2, resource: 'heart', enabled: true })
  })

  it('a stage-3 den has no upgrade', () => {
    const v = village({ artifacts: [den(0, 3)] })
    expect(keys(menuItems({ mode: 'artifact', at: at(0, 0) }, v, ctx))).toEqual([
      'move',
      'remove',
      'invite',
    ])
  })

  it('upgrade is dimmed when acorns are short; invite when hearts are short or the den is full', () => {
    const v = village({ acorn: 14, heart: 1, artifacts: [den(0)] })
    const items = menuItems({ mode: 'artifact', at: at(0, 0) }, v, ctx)
    expect(find(items, 'upgrade').enabled).toBe(false)
    expect(find(items, 'invite').enabled).toBe(false)
    // one resident, one den (capacity 2) -> one invite fits; after it the village is full
    const full = applyAction(village({ heart: 9, artifacts: [den(0)] }), { a: 'invite' }, ctx)
    expect(find(menuItems({ mode: 'artifact', at: at(0, 0) }, full, ctx), 'invite').enabled).toBe(
      false,
    )
  })

  it('remove is dimmed when the beds left would not house the residents', () => {
    const lone = village({ artifacts: [den(0)] })
    expect(find(menuItems({ mode: 'artifact', at: at(0, 0) }, lone, ctx), 'remove').enabled).toBe(
      true,
    ) // 1 resident, capacity 1 without a den
    const two = applyAction(village({ heart: 9, artifacts: [den(0)] }), { a: 'invite' }, ctx)
    expect(find(menuItems({ mode: 'artifact', at: at(0, 0) }, two, ctx), 'remove').enabled).toBe(
      false,
    )
  })

  it('move -> move mode; an empty slot then moves, outside cancels', () => {
    const s: DecorState = { mode: 'artifact', at: at(0, 0) }
    const items = menuItems(s, village({ artifacts: [tree] }), ctx)
    const moving = step(s, { t: 'item', key: 'move' }, items)
    expect(moving).toEqual({ state: { mode: 'move', at: at(0, 0) } })
    expect(menuItems(moving.state, village({ artifacts: [tree] }), ctx)).toEqual([])
    expect(step(moving.state, { t: 'slot', at: at(2, 4) })).toEqual({
      state: { mode: 'on' },
      action: { a: 'move', from: at(0, 0), to: at(2, 4) },
    })
    expect(step(moving.state, { t: 'outside' }).state).toEqual({ mode: 'on' })
  })

  it('remove and upgrade and invite emit actions and return to on', () => {
    const s: DecorState = { mode: 'artifact', at: at(0, 0) }
    const items = menuItems(s, village({ acorn: 20, heart: 2, artifacts: [den(0)] }), ctx)
    expect(step(s, { t: 'item', key: 'remove' }, items)).toEqual({
      state: { mode: 'on' },
      action: { a: 'remove', at: at(0, 0) },
    })
    expect(step(s, { t: 'item', key: 'upgrade' }, items).action).toEqual({
      a: 'upgrade',
      at: at(0, 0),
    })
    expect(step(s, { t: 'item', key: 'invite' }, items).action).toEqual({ a: 'invite' })
  })

  it('a vanished artifact gives no items and the next tap returns to on', () => {
    const s: DecorState = { mode: 'artifact', at: at(0, 0) }
    const v = village()
    expect(menuItems(s, v, ctx)).toEqual([])
    expect(step(s, { t: 'item', key: 'move' }, []).state).toEqual({ mode: 'on' })
    expect(step(s, { t: 'outside' }, []).state).toEqual({ mode: 'on' })
  })
})

describe('resident row', () => {
  const rid = 'raccoon-1'
  const s: DecorState = { mode: 'resident', id: rid }

  it('lists the eight skins; locked ones carry the glint price', () => {
    const items = menuItems(s, village({ glint: 4 }), ctx)
    expect(keys(items)).toEqual(Object.keys(R.skins))
    expect(find(items, 'flower')).toMatchObject({ cost: 3, resource: 'glint', enabled: true })
    expect(find(items, 'scarf')).toMatchObject({ cost: 4, enabled: true })
    expect(find(items, 'hardhat')).toMatchObject({ cost: 5, enabled: false })
  })

  it('unlocked skins are enabled and free; the worn one is on', () => {
    const v0 = village({ glint: 3 })
    const v1 = applyAction(v0, { a: 'skin', id: rid, skin: 'flower' }, ctx)
    const items = menuItems(s, v1, ctx)
    expect(find(items, 'flower')).toMatchObject({ enabled: true, on: true })
    expect(find(items, 'flower').cost).toBeUndefined()
    expect(find(items, 'ribbon').on).toBeFalsy()
  })

  it('an enabled item emits a skin action and closes the row', () => {
    const items = menuItems(s, village({ glint: 4 }), ctx)
    expect(step(s, { t: 'item', key: 'flower' }, items)).toEqual({
      state: { mode: 'on' },
      action: { a: 'skin', id: rid, skin: 'flower' },
    })
    expect(step(s, { t: 'item', key: 'hardhat' }, items)).toEqual({ state: s })
  })

  it('an unknown resident gives no items', () => {
    expect(menuItems({ mode: 'resident', id: 'ghost' }, village(), ctx)).toEqual([])
  })
})

describe('applyAction', () => {
  it('builds once: a second identical build is refused and returns the first result', () => {
    const v = village({ acorn: 5 })
    const a = { a: 'build', kind: 'den', at: at(0, 0) } as const
    const first = applyAction(v, a, ctx)
    expect(first.home.inventory.acorn).toBe(0)
    expect(first.home.artifacts).toHaveLength(1)
    const second = applyAction(first, a, ctx)
    expect(second).toBe(first)
    expect(second.home.inventory.acorn).toBe(0)
  })

  it('refuses with the same object: short, occupied, invalid', () => {
    const v = village({ acorn: 2 })
    expect(applyAction(v, { a: 'build', kind: 'den', at: at(0, 0) }, ctx)).toBe(v)
    expect(applyAction(v, { a: 'move', from: at(0, 0), to: at(0, 1) }, ctx)).toBe(v)
    expect(applyAction(v, { a: 'remove', at: at(0, 0) }, ctx)).toBe(v)
    expect(applyAction(v, { a: 'upgrade', at: at(0, 0) }, ctx)).toBe(v)
    expect(applyAction(v, { a: 'invite' }, ctx)).toBe(v) // no hearts
    expect(applyAction(v, { a: 'skin', id: 'raccoon-1', skin: 'flower' }, ctx)).toBe(v) // no glint
    const rich = village({ glint: 9 })
    expect(applyAction(rich, { a: 'skin', id: 'ghost', skin: 'flower' }, ctx)).toBe(rich)
  })

  it('moves, upgrades and removes (refund)', () => {
    const v = village({ acorn: 15, artifacts: [den(0)] })
    const moved = applyAction(v, { a: 'move', from: at(0, 0), to: at(1, 1) }, ctx)
    expect(moved.home.artifacts[0]).toMatchObject({ lane: 1, i: 1 })
    const up = applyAction(v, { a: 'upgrade', at: at(0, 0) }, ctx)
    expect(up.home.artifacts[0].stage).toBe(2)
    expect(up.home.inventory.acorn).toBe(0)
    const gone = applyAction(v, { a: 'remove', at: at(0, 0) }, ctx)
    expect(gone.home.artifacts).toEqual([])
    expect(gone.home.inventory.acorn).toBe(20)
  })

  it('refuses removing a den that houses residents', () => {
    const two = applyAction(village({ heart: 9, artifacts: [den(0)] }), { a: 'invite' }, ctx)
    expect(applyAction(two, { a: 'remove', at: at(0, 0) }, ctx)).toBe(two)
  })

  it('invite adds a resident and spends hearts', () => {
    const v = village({ heart: 2, artifacts: [den(0)] })
    const r = applyAction(v, { a: 'invite' }, ctx)
    expect(r.residents).toHaveLength(v.residents.length + 1)
    expect(r.home.inventory.heart).toBe(0)
    expect(r.home.joins).toBe(1)
  })

  it('a locked skin with enough glint unlocks and is worn; the same again takes it off', () => {
    const v = village({ glint: 4 })
    const worn = applyAction(v, { a: 'skin', id: 'raccoon-1', skin: 'scarf' }, ctx)
    expect(worn.home.unlockedSkins).toEqual(['scarf'])
    expect(worn.home.inventory.glint).toBe(0)
    expect(worn.home.skins['raccoon-1']).toEqual({ neck: 'scarf' })
    const off = applyAction(worn, { a: 'skin', id: 'raccoon-1', skin: 'scarf' }, ctx)
    expect(off.home.skins['raccoon-1']).toEqual({})
    expect(off.home.inventory.glint).toBe(0)
  })

  it('never mutates its input', () => {
    const v = village({ acorn: 5 })
    const before = JSON.stringify(v.home)
    applyAction(v, { a: 'build', kind: 'den', at: at(0, 0) }, ctx)
    expect(JSON.stringify(v.home)).toBe(before)
  })
})

describe('the book', () => {
  const at12 = at(1, 2)
  it.each<[DecorState, DecorTap, ReturnType<typeof decorReduce>]>([
    [{ mode: 'off' }, { t: 'book' }, { state: { mode: 'off' } }],
    [{ mode: 'on' }, { t: 'book' }, { state: { mode: 'book' }, action: { a: 'read' } }],
    [
      { mode: 'build', at: at12 },
      { t: 'book' },
      { state: { mode: 'book' }, action: { a: 'read' } },
    ],
    [{ mode: 'book' }, { t: 'book' }, { state: { mode: 'on' } }],
    [{ mode: 'book' }, { t: 'esc' }, { state: { mode: 'on' } }],
    [{ mode: 'book' }, { t: 'outside' }, { state: { mode: 'on' } }],
    [{ mode: 'book' }, { t: 'button' }, { state: { mode: 'off' } }],
    [{ mode: 'book' }, { t: 'relic', id: 'coin' }, { state: { mode: 'book', pick: 'coin' } }],
    [{ mode: 'book', pick: 'coin' }, { t: 'panel' }, { state: { mode: 'book', pick: 'coin' } }],
    [{ mode: 'book' }, { t: 'slot', at: at12 }, { state: { mode: 'book' } }],
  ])('%o + %o', (s, tap, want) => expect(decorReduce(s, tap, [])).toEqual(want))
  it('tapOf', () => {
    expect(tapOf('book')).toEqual({ t: 'book' })
    expect(tapOf('relic:coin')).toEqual({ t: 'relic', id: 'coin' })
    expect(tapOf('panel')).toEqual({ t: 'panel' })
    expect(tapOf('empty:coin')).toEqual({ t: 'panel' })
  })
  it('read clears unseen once', () => {
    const v0 = village({ artifacts: [den(0)] })
    const v = {
      ...v0,
      story: {
        ...deriveStory(v0.home, v0.residents, { now: 0, season: 'winter' }),
        unseen: 2,
      },
    }
    expect(applyAction(v, { a: 'read' }, ctx).story!.unseen).toBe(0)
    const seen = { ...v, story: { ...v.story, unseen: 0 } }
    expect(applyAction(seen, { a: 'read' }, ctx)).toBe(seen)
    const bare = village()
    expect(applyAction(bare, { a: 'read' }, ctx)).toBe(bare)
  })
})
