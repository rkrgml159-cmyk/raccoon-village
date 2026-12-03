import { describe, expect, it } from 'vitest'
import traitsJson from '../../../data/behavior/traits.json'
import { TEST_RULES } from '../economy/fixtures'
import { mulberry32 } from '@domain/rng'
import { validateTraitTable } from '@domain/mind/Traits'
import type { Needs } from '@domain/mind/Needs'
import type { Artifact } from '@domain/homestead/Homestead'
import { slotX } from '@domain/homestead/Slots'
import { createResident, spriteStateOf, type Resident } from '@domain/resident/Resident'
import { REACH, RIG_DEFAULT_PROFILE, type Profile } from '@domain/resident/UtilityAI'
import { startDuet, type DuetType } from '@domain/social/Duets'
import { pairKey } from '@domain/social/Relations'
import {
  createVillageState,
  freeBeds,
  pet,
  startCarry,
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

const den = (lane: 0 | 1 | 2, i: number, stage = 1): Artifact => ({
  kind: 'den',
  lane,
  i,
  stage,
  spent: 5,
})
const bench = (lane: 0 | 1 | 2, i: number): Artifact => ({ kind: 'bench', lane, i, spent: 8 })
const SLEEPER = profile({ sleep: 1 })
const AWAKE = profile({ idle: 1 })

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

  it('goes idle when the tree is moved mid-errand or removed mid-gather', () => {
    const s = village([ready(0.2)], [tree(1, 3, 1)])
    const walking = run(s, 3, env(), mulberry32(1)).state
    expect(get(walking, 'a').state).toBe('errand')
    const moved = { ...walking, home: { ...walking.home, artifacts: [tree(1, 0, 1)] } }
    const r1 = stepVillage(moved, 100, env(), mulberry32(1)).state
    expect(get(r1, 'a').state).toBe('idle')
    expect(get(r1, 'a').errand).toBeUndefined()

    const near = village([ready()], [tree(1, 2, 1)])
    const acting = run(near, 50, env(), mulberry32(2), 100, (st) => get(st, 'a').state === 'gather')
    expect(get(acting.state, 'a').state).toBe('gather')
    const gone = { ...acting.state, home: { ...acting.state.home, artifacts: [] } }
    const r2 = stepVillage(gone, 100, env(), mulberry32(1))
    expect(get(r2.state, 'a').state).toBe('idle')
    expect(r2.state.home.inventory.acorn).toBe(0)
    expect(r2.events.some((e) => e.kind === 'gain')).toBe(false)
  })

  describe('den sleep', () => {
    const at = { lane: 0 as const, i: 2 }
    const sleepy = (): VillageState => {
      const s = village([ready(0.4), { ...createResident('b', 0.6), stateT: 10 }], [den(0, 2)])
      setNeeds(s, 'a', { sleepy: 0.9 })
      setNeeds(s, 'b', { sleepy: 0.9 })
      return s
    }
    const e = env({ profileOf: () => SLEEPER })
    const asleepInside = (): VillageState => {
      const first = stepVillage(sleepy(), 100, e, mulberry32(1)).state
      return run(first, 100, e, mulberry32(2), 100, (st) => get(st, 'a').state !== 'errand').state
    }

    it('takes the free bed at departure; the second sleeper sleeps where it is', () => {
      const first = stepVillage(sleepy(), 100, e, mulberry32(1)).state
      expect(get(first, 'a').state).toBe('errand')
      expect(get(first, 'a').errand).toEqual({ act: 'sleep', at })
      expect(get(first, 'a').stateT).toBe(TEST_RULES.errandMs)
      expect(freeBeds(first, at)).toBe(0)
      expect(get(first, 'b').state).toBe('sleep')
      expect(get(first, 'b').hidden).toBeUndefined()
      expect(get(first, 'b').errand).toBeUndefined()

      const inside = asleepInside()
      const a = get(inside, 'a')
      expect(a.state).toBe('sleep')
      expect(a.hidden).toBe(true)
      expect(a.lane).toBe(1)
      expect(Math.abs(a.x - slotX(2, RANGE))).toBeLessThanOrEqual(REACH)
      expect(get(inside, 'b').hidden).toBeUndefined()
      expect(freeBeds(inside, at)).toBe(0)
    })

    it('leaves the den when sleep ends', () => {
      const awake = env({ profileOf: () => AWAKE })
      const r = run(asleepInside(), 400, awake, mulberry32(3), 100, (st) => {
        return get(st, 'a').state !== 'sleep'
      }).state
      expect(get(r, 'a').state).not.toBe('sleep')
      expect(get(r, 'a').hidden).toBeUndefined()
      expect(get(r, 'a').errand).toBeUndefined()
      expect(r.minds.a.needs.sleepy).toBe(0)
      expect(freeBeds(r, at)).toBe(1)
    })

    it('a den removed under a sleeper shows it again, still asleep', () => {
      const inside = asleepInside()
      const gone = { ...inside, home: { ...inside.home, artifacts: [] } }
      const a = get(stepVillage(gone, 100, e, mulberry32(4)).state, 'a')
      expect(a.state).toBe('sleep')
      expect(a.hidden).toBeUndefined()
    })

    it('without a den the resident sleeps in place', () => {
      const s = village([ready()])
      setNeeds(s, 'a', { sleepy: 0.9 })
      const a = get(stepVillage(s, 100, e, mulberry32(1)).state, 'a')
      expect(a.state).toBe('sleep')
      expect(a.errand).toBeUndefined()
      expect(a.hidden).toBeUndefined()
    })

    it('goes idle when the den is moved mid-errand or cannot be reached', () => {
      const first = stepVillage(sleepy(), 100, e, mulberry32(1)).state
      const moved = { ...first, home: { ...first.home, artifacts: [den(2, 4)] } }
      const a = get(stepVillage(moved, 100, e, mulberry32(1)).state, 'a')
      expect(a.state).toBe('idle')
      expect(a.errand).toBeUndefined()

      const far = env({ profileOf: () => SLEEPER, slotX: () => 5 })
      const start = stepVillage(sleepy(), 100, far, mulberry32(1)).state
      const r = run(start, 250, far, mulberry32(1), 100, (st) => get(st, 'a').state !== 'errand')
      expect(get(r.state, 'a').state).toBe('idle')
      expect(get(r.state, 'a').hidden).toBeUndefined()
    })
  })

  it('sitTogether that starts near a bench on the same lane seats both at the bench', () => {
    const X = slotX(2, RANGE)
    const seated = (benchLane: 0 | 1 | 2): VillageState => {
      for (let v = 0; v < 1; v += 0.01) {
        const s = village(
          [createResident('a', X + 0.05), createResident('b', X + 0.05)],
          [bench(benchLane, 2)],
        )
        s.met.add(pairKey('a', 'b'))
        s.relations.add('a', 'b', 0.5)
        patch(s, 'b', { stateT: 1e9 })
        patch(s, 'a', { state: 'approach', targetId: 'b', stateT: 20_000 })
        const r = stepVillage(s, 100, env(), () => v).state
        if (r.duets[0]?.type === 'sitTogether') return r
      }
      throw new Error('no sitTogether')
    }
    const near = seated(1)
    expect(Math.abs(get(near, 'a').x - X)).toBeLessThan(0.001)
    expect(Math.abs(get(near, 'b').x - X)).toBeLessThan(0.001)
    const other = seated(0)
    expect(get(other, 'a').x).toBeCloseTo(X + 0.05, 9)
    expect(get(other, 'b').x).toBeCloseTo(X + 0.05, 9)
  })

  describe('hearts', () => {
    const key = pairKey('a', 'b')
    const START = 10_000_000
    /** A running duet that ends at sim START + its duration. */
    const duet = (type: DuetType, heartAt?: number): VillageState => {
      const s = village([createResident('a', 0.3), createResident('b', 0.35)])
      s.met.add(key)
      s.simMs = START
      if (heartAt !== undefined) s.home = { ...s.home, heartAt: { [key]: heartAt } }
      const d = startDuet('d0', type, 'a', 'b', () => 0)
      s.duets = [d]
      for (const id of ['a', 'b'])
        patch(s, id, { state: 'duet', duetId: 'd0', stateT: d.durationMs })
      return s
    }
    const finish = (s: VillageState, e = env()): VillageState =>
      run(s, 200, e, mulberry32(1), 100, (st) => st.duetLog.length > 0).state
    const END = START + 3000 // greet lasts 3 s

    it('a duet that ends gives one heart', () => {
      const r = finish(duet('greet'))
      expect(r.home.inventory.heart).toBe(1)
      expect(r.home.heartAt[key]).toBe(END)
    })

    it('the same pair gives no heart again within pairEveryMs but still bonds', () => {
      const r = finish(duet('greet', END - 3_599_999))
      expect(r.home.inventory.heart).toBe(0)
      expect(r.relations.get('a', 'b')).toBeGreaterThan(0)
      expect(finish(duet('greet', END - 3_600_000)).home.inventory.heart).toBe(1)
    })

    it('a quarrel gives no heart', () => {
      expect(finish(duet('quarrel')).home.inventory.heart).toBe(0)
    })

    it('without rules home is untouched', () => {
      const s = duet('greet')
      const r = finish(s, env({ rules: undefined }))
      expect(r.duetLog).toHaveLength(1)
      expect(r.home).toEqual(s.home)
    })
  })

  describe('pet', () => {
    const id = 'raccoon-1'
    const one = (): VillageState => village([createResident(id, 0.5)])

    it('gives a heart once per petEveryMs of real time', () => {
      const s = one()
      const r1 = pet(s, id, 1_000_000, TEST_RULES)
      expect(r1.got).toBe(true)
      expect(r1.state.home.inventory.heart).toBe(1)
      expect(r1.state.home.pettedAt[id]).toBe(1_000_000)
      const r2 = pet(r1.state, id, 1_179_999, TEST_RULES)
      expect(r2.got).toBe(false)
      expect(r2.state).toBe(r1.state)
      const r3 = pet(r1.state, id, 1_180_000, TEST_RULES)
      expect(r3.got).toBe(true)
      expect(r3.state.home.inventory.heart).toBe(2)
    })

    it('refuses an unknown id, a bad time and a hidden resident', () => {
      const s = one()
      for (const r of [pet(s, 'nobody', 1_000_000, TEST_RULES), pet(s, id, NaN, TEST_RULES)]) {
        expect(r.got).toBe(false)
        expect(r.state).toBe(s)
      }
      patch(s, id, { hidden: true })
      expect(pet(s, id, 1_000_000, TEST_RULES)).toEqual({ state: s, got: false })
    })

    it('a pettedAt in the future (clock went back) counts as past', () => {
      const s = one()
      s.home = { ...s.home, pettedAt: { [id]: 5_000_000 } }
      const r = pet(s, id, 1_000_000, TEST_RULES)
      expect(r.got).toBe(true)
      expect(r.state.home.pettedAt[id]).toBe(1_000_000)
    })
  })

  describe('carry', () => {
    const many = (n: number, artifacts: Artifact[] = [den(2, 1)]): VillageState =>
      village(
        Array.from({ length: n }, (_, i) => createResident(`r${i}`, 0.1 + i * 0.1)),
        artifacts,
      )
    const carriers = (s: VillageState): Resident[] => s.residents.filter((r) => r.state === 'carry')
    const sum = (rs: Resident[], load: 'acorn' | 'glint'): number =>
      rs.filter((r) => r.errand?.load === load).reduce((n, r) => n + (r.errand?.amount ?? 0), 0)
    const STASH = env({ stashX: 0.05 })

    it('up to carry.max residents carry exactly the reward from the den', () => {
      const s = many(7)
      const r = startCarry(s, { acorn: 12, glint: 2, heart: 0 }, STASH, TEST_RULES)
      const cs = carriers(r)
      expect(cs.map((c) => c.id)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4'])
      expect(sum(cs, 'acorn')).toBe(12)
      expect(sum(cs, 'glint')).toBe(2)
      for (const c of cs) {
        expect(c.errand?.act).toBe('carry')
        expect(c.errand?.amount).toBeGreaterThan(0)
        expect(c.stateT).toBe(TEST_RULES.carry.ms)
        expect(c.x).toBe(slotX(1, RANGE))
      }
      expect(get(r, 'r5')).toEqual(get(s, 'r5'))
      expect(s.residents.every((x) => x.state === 'idle')).toBe(true)
    })

    it('nothing to carry or nobody free returns the same state', () => {
      const s = many(3)
      expect(startCarry(s, { acorn: 0, glint: 0, heart: 0 }, STASH, TEST_RULES)).toBe(s)
      expect(startCarry(s, { acorn: 0, glint: 0, heart: 4 }, STASH, TEST_RULES)).toBe(s)
      for (const id of ['r0', 'r1', 'r2']) patch(s, id, { state: 'sleep' })
      expect(startCarry(s, { acorn: 3, glint: 0, heart: 0 }, STASH, TEST_RULES)).toBe(s)
    })

    it('busy residents are not picked', () => {
      const s = many(7)
      patch(s, 'r0', { state: 'duet', duetId: 'd0' })
      patch(s, 'r1', { state: 'approach', targetId: 'r2' })
      patch(s, 'r2', { state: 'sleep', hidden: true })
      patch(s, 'r3', { state: 'gather', errand: { act: 'gather', at: { lane: 1, i: 2 } } })
      patch(s, 'r4', { hidden: true })
      const r = startCarry(s, { acorn: 12, glint: 2, heart: 0 }, STASH, TEST_RULES)
      expect(carriers(r).map((c) => c.id)).toEqual(['r5', 'r6'])
      expect(sum(carriers(r), 'acorn')).toBe(12)
      expect(sum(carriers(r), 'glint')).toBe(2)
    })

    it('a lone carrier takes the acorns only; small amounts use fewer carriers', () => {
      const one = startCarry(many(1), { acorn: 5, glint: 2, heart: 0 }, STASH, TEST_RULES)
      expect(get(one, 'r0').errand).toEqual({ act: 'carry', load: 'acorn', amount: 5 })
      const few = startCarry(many(7), { acorn: 0, glint: 2, heart: 0 }, STASH, TEST_RULES)
      expect(carriers(few).map((c) => c.errand?.amount)).toEqual([1, 1])
    })

    it('without a den starts at the end of its range far from the stash', () => {
      const reward = { acorn: 2, glint: 0, heart: 0 }
      const r = startCarry(many(1, []), reward, STASH, TEST_RULES)
      expect(get(r, 'r0').x).toBe(RANGE[1])
      const right = startCarry(many(1, []), reward, env({ stashX: 0.9 }), TEST_RULES)
      expect(get(right, 'r0').x).toBe(RANGE[0])
      expect(get(right, 'r0').facing).toBe('right')
      const noSlots = startCarry(
        many(1),
        reward,
        env({ slotX: undefined, stashX: 0.9 }),
        TEST_RULES,
      )
      expect(get(noSlots, 'r0').x).toBe(RANGE[0])
    })

    it('starts at the den nearest to each carrier', () => {
      const s = many(7, [den(0, 0), den(2, 4)])
      const r = startCarry(s, { acorn: 2, glint: 0, heart: 0 }, STASH, TEST_RULES)
      expect(get(r, 'r0').x).toBe(slotX(0, RANGE))
      expect(get(r, 'r1').x).toBe(slotX(0, RANGE))
      const late = village([createResident('z', 0.8)], [den(0, 0), den(2, 4)])
      const z = startCarry(late, { acorn: 2, glint: 0, heart: 0 }, STASH, TEST_RULES)
      expect(get(z, 'z').x).toBe(slotX(4, RANGE))
    })

    it('walks 0.9 to the stash within carry.ms, delivers once and goes idle', () => {
      const e = env({ slotX: () => 0.95, stashX: 0.05 })
      const s = startCarry(many(1), { acorn: 12, glint: 0, heart: 0 }, e, TEST_RULES)
      expect(get(s, 'r0').x).toBe(0.95)
      const mid = run(s, 60, e, mulberry32(1)).state
      expect(get(mid, 'r0').state).toBe('carry')
      expect(get(mid, 'r0').x).toBeCloseTo(0.5, 2)
      expect(get(mid, 'r0').facing).toBe('left')
      const r = run(s, 200, e, mulberry32(1), 100, (st) => get(st, 'r0').state !== 'carry')
      expect(r.state.realMs).toBeLessThanOrEqual(TEST_RULES.carry.ms)
      expect(Math.abs(get(r.state, 'r0').x - 0.05)).toBeLessThanOrEqual(REACH)
      expect(get(r.state, 'r0').state).toBe('idle')
      expect(get(r.state, 'r0').errand).toBeUndefined()
      const delivered = r.events.filter((x) => x.kind === 'deliver')
      expect(delivered).toEqual([{ kind: 'deliver', id: 'r0', load: 'acorn', amount: 12 }])
      expect(r.state.home.inventory).toEqual(s.home.inventory)
    })

    it('lands on the stash when its time runs out; one already there delivers at once', () => {
      const carrying = (x: number, stateT: number): VillageState => {
        const s = many(1, [])
        const errand = { act: 'carry' as const, load: 'glint' as const, amount: 2 }
        patch(s, 'r0', { x, state: 'carry', stateT, errand, facing: 'left' })
        return s
      }
      const e = env({ stashX: 0.9 })
      const late = run(carrying(0.1, 300), 2, e, mulberry32(1)).state
      expect(get(late, 'r0').state).toBe('carry')
      expect(get(late, 'r0').facing).toBe('right')
      const r = stepVillage(late, 100, e, mulberry32(1))
      expect(get(r.state, 'r0')).toMatchObject({ state: 'idle', x: 0.9 })
      expect(r.events).toContainEqual({ kind: 'deliver', id: 'r0', load: 'glint', amount: 2 })
      const there = stepVillage(carrying(0.9, 5000), 100, e, mulberry32(1))
      expect(get(there.state, 'r0')).toMatchObject({ state: 'idle', facing: 'left' })
      expect(there.events).toContainEqual({ kind: 'deliver', id: 'r0', load: 'glint', amount: 2 })
    })

    it('without stashX delivers on the first step; it also finishes without rules', () => {
      for (const e of [env(), env({ rules: undefined, slotX: undefined, stashX: 0.05 })]) {
        const s = startCarry(many(1), { acorn: 3, glint: 0, heart: 0 }, env(), TEST_RULES)
        const steps = e.rules ? 1 : 200
        const r = run(s, steps, e, mulberry32(1), 100, (st) => get(st, 'r0').state !== 'carry')
        expect(get(r.state, 'r0').state).toBe('idle')
        expect(r.events).toContainEqual({ kind: 'deliver', id: 'r0', load: 'acorn', amount: 3 })
      }
    })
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
