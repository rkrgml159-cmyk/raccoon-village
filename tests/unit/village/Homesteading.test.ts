import { describe, expect, it } from 'vitest'
import traitsJson from '../../../data/behavior/traits.json'
import { TEST_RULES } from '../economy/fixtures'
import { mulberry32 } from '@domain/rng'
import { validateTraitTable } from '@domain/mind/Traits'
import type { Needs } from '@domain/mind/Needs'
import type { Artifact } from '@domain/homestead/Homestead'
import { slotX } from '@domain/homestead/Slots'
import { createResident, spriteStateOf, type Resident } from '@domain/resident/Resident'
import { RIG_DEFAULT_PROFILE, type Profile } from '@domain/resident/UtilityAI'
import { pairKey } from '@domain/social/Relations'
import {
  createVillageState,
  stepVillage,
  type SimEnv,
  type SimEvent,
  type VillageState,
} from '@domain/village/Simulation'

const table = validateTraitTable(traitsJson)
const RANGE = [0.05, 0.95] as const
const ZERO = { idle: 0, walk: 0, sit: 0, sleep: 0, forage: 0, approach: 0 }
const profile = (w: Partial<typeof ZERO> = {}): Profile => ({
  walkSpeed: 0.06,
  weights: { default: { ...ZERO, ...w }, night: { ...ZERO, ...w } },
  nocturnal: false,
})
/** Only homestead weights are left (rules add gather / peek). */
const HOMEBODY = profile()

const env = (o: Partial<SimEnv> = {}): SimEnv => ({
  phase: 'day',
  speed: 1,
  walkRangeOf: () => RANGE,
  profileOf: () => HOMEBODY,
  nocturnalOf: () => false,
  traitTable: table,
  rules: TEST_RULES,
  slotX: (i) => slotX(i, RANGE),
  ...o,
})

const tree = (lane: 0 | 1 | 2, i: number, stock: number): Artifact => ({
  kind: 'tree',
  lane,
  i,
  stock,
  spent: 3,
})
const well = (lane: 0 | 1 | 2, i: number, stock: number): Artifact => ({
  kind: 'well',
  lane,
  i,
  stock,
  spent: 12,
})

function village(residents: Resident[], artifacts: Artifact[] = [], seed = 1): VillageState {
  const s = createVillageState(residents, seed)
  for (const r of residents) s.minds[r.id].traits = ['calm', 'tidy']
  s.home = { ...s.home, artifacts }
  return s
}
const setNeeds = (s: VillageState, id: string, n: Partial<Needs>): void => {
  s.minds[id].needs = { ...s.minds[id].needs, ...n }
}
const patch = (s: VillageState, id: string, p: Partial<Resident>): void => {
  s.residents = s.residents.map((r) => (r.id === id ? { ...r, ...p } : r))
}
const get = (s: VillageState, id: string): Resident => s.residents.find((r) => r.id === id)!
function run(
  s: VillageState,
  steps: number,
  e: SimEnv,
  rng: () => number,
  dt = 100,
  until?: (s: VillageState) => boolean,
) {
  let state = s
  const events: SimEvent[] = []
  for (let n = 0; n < steps; n++) {
    const r = stepVillage(state, dt, e, rng)
    state = r.state
    events.push(...r.events)
    if (until?.(state)) break
  }
  return { state, events }
}
/** One resident on lane 1 about to pick its next state. */
const ready = (x = 0.5): Resident => ({ ...createResident('a', x), stateT: 10 })

describe('Homesteading', () => {
  it('a village without rules ignores home entirely (same result, same rng draws)', () => {
    const go = (artifacts: Artifact[]) => {
      const rs = Array.from({ length: 5 }, (_, i) =>
        createResident(`r${i}`, 0.15 + i * 0.15, { lane: (i % 3) as 0 | 1 | 2 }),
      )
      const s = createVillageState(rs, 42)
      s.home = { ...s.home, artifacts }
      const base = mulberry32(8)
      let draws = 0
      const rng = (): number => {
        draws++
        return base()
      }
      const e = env({ rules: undefined, profileOf: () => RIG_DEFAULT_PROFILE })
      const r = run(s, 2000, e, rng, 250)
      return { r, draws, home: s.home }
    }
    const full = go([tree(0, 1, 3), tree(1, 2, 3), tree(2, 3, 3), well(1, 4, 2)])
    const empty = go([])
    expect(full.r.state.residents).toEqual(empty.r.state.residents)
    expect(full.r.state.duetLog).toEqual(empty.r.state.duetLog)
    expect(full.draws).toBe(empty.draws)
    expect(full.r.state.home).toBe(full.home)
    expect(full.r.events.some((e) => e.kind === 'gain')).toBe(false)
    const states = new Set(full.r.state.residents.map((r) => r.state))
    for (const st of ['errand', 'gather', 'peek', 'carry'] as const)
      expect(states.has(st)).toBe(false)
  })

  it('gather: walks to the tree, shakes it, then gains an acorn', () => {
    const s = village([ready()], [tree(1, 2, 1)])
    setNeeds(s, 'a', { hunger: 0.5 })
    const first = stepVillage(s, 100, env(), mulberry32(1))
    expect(get(first.state, 'a').state).toBe('errand')
    expect(get(first.state, 'a').errand).toEqual({ act: 'gather', at: { lane: 1, i: 2 } })
    expect(get(first.state, 'a').stateT).toBe(TEST_RULES.errandMs)
    const acting = run(
      first.state,
      50,
      env(),
      mulberry32(2),
      100,
      (st) => get(st, 'a').state !== 'errand',
    )
    expect(get(acting.state, 'a').state).toBe('gather')
    expect(spriteStateOf('gather')).toBe('shake')
    const t = get(acting.state, 'a').stateT
    expect(t).toBeGreaterThanOrEqual(TEST_RULES.actMs[0] - 100)
    expect(t).toBeLessThanOrEqual(TEST_RULES.actMs[1])
    const done = run(
      acting.state,
      200,
      env(),
      mulberry32(3),
      100,
      (st) => get(st, 'a').state !== 'gather',
    )
    expect(get(done.state, 'a').state).toBe('idle')
    expect(get(done.state, 'a').errand).toBeUndefined()
    expect(done.state.home.inventory.acorn).toBe(1)
    expect(done.state.home.artifacts[0].stock).toBeCloseTo(0, 1)
    expect(done.state.minds.a.needs.hunger).toBeCloseTo(0.2, 2)
    expect(done.events).toContainEqual({ kind: 'gain', id: 'a', resource: 'acorn' })
  })

  it('never starts an errand while no tree has stock', () => {
    let s = village([ready()], [tree(1, 2, 0)])
    const rng = mulberry32(4)
    for (let n = 0; n < 3000; n++) {
      s = stepVillage(s, 100, env(), rng).state
      expect(get(s, 'a').state).not.toBe('errand')
    }
    expect(s.home.inventory.acorn).toBe(0)
  })

  it('picks a tree on its own lane first', () => {
    const s = village([ready(0.3)], [tree(0, 1, 2), tree(1, 4, 2)])
    const r = stepVillage(s, 100, env(), mulberry32(1)).state
    expect(get(r, 'a').errand?.at).toEqual({ lane: 1, i: 4 })
  })

  it('walks to a tree on another lane and keeps its own lane', () => {
    const s = village([ready(0.5)], [tree(0, 4, 2)])
    const first = stepVillage(s, 100, env(), mulberry32(1)).state
    expect(get(first, 'a').errand?.at).toEqual({ lane: 0, i: 4 })
    const r = run(first, 30, env(), mulberry32(1)).state
    expect(get(r, 'a').state).toBe('errand')
    expect(get(r, 'a').x).toBeGreaterThan(0.5)
    expect(get(r, 'a').lane).toBe(1)
  })

  it('gives up after errandMs when the tree cannot be reached', () => {
    const s = village([ready()], [tree(1, 2, 1)])
    const far = env({ slotX: () => 5 })
    const first = stepVillage(s, 100, far, mulberry32(1)).state
    expect(get(first, 'a').state).toBe('errand')
    const mid = run(first, 190, far, mulberry32(1)).state
    expect(get(mid, 'a').state).toBe('errand')
    const r = run(mid, 15, far, mulberry32(1), 100, (st) => get(st, 'a').state !== 'errand')
    expect(get(r.state, 'a').state).toBe('idle')
    expect(r.state.realMs).toBeLessThanOrEqual(TEST_RULES.errandMs + 200)
    expect(r.state.home.inventory).toEqual({ acorn: 0, glint: 0, heart: 0 })
  })

  it('goes idle when the tree is removed or moved mid-errand or mid-gather', () => {
    const s = village([ready(0.2)], [tree(1, 3, 1)])
    const walking = run(s, 3, env(), mulberry32(1)).state
    expect(get(walking, 'a').state).toBe('errand')
    const gone = { ...walking, home: { ...walking.home, artifacts: [] } }
    const r1 = stepVillage(gone, 100, env(), mulberry32(1)).state
    expect(get(r1, 'a').state).toBe('idle')
    expect(get(r1, 'a').errand).toBeUndefined()

    const near = village([ready()], [tree(1, 2, 1)])
    const acting = run(near, 50, env(), mulberry32(2), 100, (st) => get(st, 'a').state === 'gather')
    expect(get(acting.state, 'a').state).toBe('gather')
    const moved = {
      ...acting.state,
      home: { ...acting.state.home, artifacts: [tree(1, 0, 1)] },
    }
    const r2 = stepVillage(moved, 100, env(), mulberry32(1)).state
    expect(get(r2, 'a').state).toBe('idle')
    const after = run(r2, 200, env({ slotX: () => 5 }), mulberry32(1)).state
    expect(after.home.inventory.acorn).toBe(0)
  })

  it('goes idle at arrival when another resident took the last stock', () => {
    const s = village([ready(0.2)], [tree(1, 3, 1)])
    const walking = run(s, 3, env(), mulberry32(1)).state
    const taken = { ...walking, home: { ...walking.home, artifacts: [tree(1, 3, 0)] } }
    const r = run(taken, 300, env(), mulberry32(1), 100, (st) => get(st, 'a').state !== 'errand')
    expect(get(r.state, 'a').state).toBe('idle')
    expect(r.state.home.inventory.acorn).toBe(0)
  })

  it('re-reads the target x every step', () => {
    const s = village([ready(0.5)], [tree(1, 4, 1)])
    const right = env({ slotX: () => 0.9 })
    const walking = run(s, 10, right, mulberry32(1)).state
    const x1 = get(walking, 'a').x
    expect(x1).toBeGreaterThan(0.5)
    const left = run(walking, 10, env({ slotX: () => 0.1 }), mulberry32(1)).state
    expect(get(left, 'a').state).toBe('errand')
    expect(get(left, 'a').x).toBeLessThan(x1)
    expect(get(left, 'a').facing).toBe('left')
  })

  it('peek: looks into the well and gains a glint', () => {
    const s = village([ready()], [well(1, 2, 1)])
    setNeeds(s, 'a', { bored: 0.5 })
    const acting = run(s, 50, env(), mulberry32(2), 100, (st) => get(st, 'a').state === 'peek')
    expect(get(acting.state, 'a').state).toBe('peek')
    expect(spriteStateOf(get(acting.state, 'a').state)).toBe('interact_a')
    const done = run(
      acting.state,
      200,
      env(),
      mulberry32(3),
      100,
      (st) => get(st, 'a').state !== 'peek',
    )
    expect(done.state.home.inventory.glint).toBe(1)
    expect(done.state.home.artifacts[0].stock).toBeCloseTo(0, 1)
    expect(done.state.minds.a.needs.bored).toBeCloseTo(0.3, 2)
    expect(done.events).toContainEqual({ kind: 'gain', id: 'a', resource: 'glint' })
  })

  it('forage ending finds an acorn when rng() < forageAcornChance', () => {
    const forager = profile({ forage: 1 })
    const go = (roll: number) => {
      const s = village([createResident('a', 0.5)])
      patch(s, 'a', { state: 'forage', stateT: 10 })
      return stepVillage(s, 100, env({ profileOf: () => forager }), () => roll)
    }
    const lucky = go(0.1)
    expect(lucky.state.home.inventory.acorn).toBe(1)
    expect(lucky.events).toContainEqual({ kind: 'gain', id: 'a', resource: 'acorn' })
    const unlucky = go(0.5)
    expect(unlucky.state.home.inventory.acorn).toBe(0)
    expect(unlucky.events.some((e) => e.kind === 'gain')).toBe(false)
  })

  it('stock refills on sim time', () => {
    const s = village([{ ...createResident('a', 0.5), stateT: 1e12 }], [tree(1, 2, 0)])
    const r = stepVillage(s, 10_000, env({ speed: 60 }), mulberry32(1)).state
    expect(r.home.artifacts[0].stock).toBeCloseTo(1, 9)
  })

  it('first meeting is judged by met only', () => {
    const greet = (met: boolean) => {
      const s = village([createResident('a', 0.3), createResident('b', 0.32)])
      if (met) s.met.add(pairKey('a', 'b'))
      patch(s, 'a', { state: 'approach', targetId: 'b', stateT: 20_000 })
      const e = env({ rules: undefined, profileOf: () => RIG_DEFAULT_PROFILE })
      return run(
        s,
        100,
        e,
        () => 0,
        100,
        (st) => st.duetLog.length > 0,
      )
    }
    const known = greet(true)
    expect(known.state.duetLog[0].type).toBe('greet')
    expect(known.state.relations.has('a', 'b')).toBe(true)
    expect(known.events.some((e) => e.kind === 'icon' && e.icon === 'question')).toBe(false)
    const fresh = greet(false)
    expect(fresh.state.duetLog[0].type).toBe('greet')
    expect(fresh.events).toContainEqual({ kind: 'icon', id: 'a', icon: 'question' })
    expect(fresh.events).toContainEqual({ kind: 'icon', id: 'b', icon: 'question' })
  })

  it('an act that ends after the stock ran out gives nothing', () => {
    const s = village([ready()], [tree(1, 2, 1)])
    const acting = run(s, 50, env(), mulberry32(2), 100, (st) => get(st, 'a').state === 'gather')
    const emptied = { ...acting.state, home: { ...acting.state.home, artifacts: [tree(1, 2, 0)] } }
    const r = run(emptied, 200, env(), mulberry32(3), 100, (st) => get(st, 'a').state !== 'gather')
    expect(get(r.state, 'a').state).toBe('idle')
    expect(r.state.home.inventory.acorn).toBe(0)
    expect(r.events.some((e) => e.kind === 'gain')).toBe(false)
  })

  it('errands without rules, slotX or a homestead act go idle', () => {
    const errand = (o: Partial<Resident>): VillageState => {
      const s = village([createResident('a', 0.5)], [tree(1, 2, 1)])
      patch(s, 'a', { state: 'errand', stateT: 20_000, ...o })
      return s
    }
    const at = { lane: 1 as const, i: 2 }
    const cases: [VillageState, SimEnv][] = [
      [errand({ errand: { act: 'gather', at } }), env({ rules: undefined })],
      [errand({ errand: { act: 'gather', at } }), env({ slotX: undefined })],
      [errand({ errand: { act: 'sleep', at } }), env()],
      [errand({ errand: { act: 'peek', at } }), env()],
    ]
    for (const [s, e] of cases) {
      const a = get(stepVillage(s, 100, e, mulberry32(1)).state, 'a')
      expect(a.state).toBe('idle')
      expect(a.errand).toBeUndefined()
    }
  })

  it('a busy homesteader is not pulled into a duet', () => {
    const s = village([createResident('a', 0.3), createResident('b', 0.32)], [tree(1, 2, 1)])
    s.met.add(pairKey('a', 'b'))
    patch(s, 'b', {
      state: 'gather',
      stateT: 5000,
      errand: { act: 'gather', at: { lane: 1, i: 2 } },
    })
    patch(s, 'a', { state: 'approach', targetId: 'b', stateT: 20_000 })
    const r = stepVillage(s, 100, env({ slotX: () => 0.32 }), mulberry32(1)).state
    expect(r.duets).toHaveLength(0)
    expect(get(r, 'b').state).toBe('gather')
  })
})
