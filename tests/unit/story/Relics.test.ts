import { describe, expect, it } from 'vitest'
import traitsJson from '../../../data/behavior/traits.json'
import { TEST_RULES as R } from '../economy/fixtures'
import type { EconomyRules } from '@domain/economy/Rules'
import type { Artifact } from '@domain/homestead/Homestead'
import { slotX } from '@domain/homestead/Slots'
import { mulberry32 } from '@domain/rng'
import { validateTraitTable } from '@domain/mind/Traits'
import type { Resident } from '@domain/resident/Resident'
import type { Profile } from '@domain/resident/UtilityAI'
import { RELICS, SPECIES } from '@domain/sprites/catalog'
import { allVariants } from '@domain/sprites/SpriteRegistry'
import { resolveVariant } from '@domain/sprites/Palette'
import type { RelicDef } from '@domain/story/RelicData'
import { pickRelic, relicChance, rollBuildRelic } from '@domain/story/Relics'
import type { StoryState } from '@domain/story/Story'
import { createHomeVillage, type JoinInput } from '@domain/village/Joining'
import { stepVillage, type SimEnv, type VillageState } from '@domain/village/Simulation'

const JOIN_INPUT: JoinInput = {
  species: SPECIES,
  variantsOf: (_id, sp) => allVariants(sp),
  bodyScaleOf: (id, v) => resolveVariant(SPECIES[id], v).bodyScale,
}
const TABLE: RelicDef[] = [
  { id: 'rusty-spoon', from: 'fixed', weight: 0 },
  { id: 'calendar', from: 'fixed', weight: 0 },
  { id: 'translator', from: 'fixed', weight: 0 },
  { id: 'a', from: 'dig', weight: 3 },
  { id: 'b', from: 'dig', weight: 1 },
]
const story = (relics: string[] = [], peak = 0): StoryState => ({
  chapter: 1,
  relics,
  peak,
  firsts: { beast: false, human: false },
  unseen: 0,
})
const rules = (r: Partial<EconomyRules['relics']>): EconomyRules => ({
  ...R,
  relics: { onBuild: 0, onPeek: 0, onForage: 0, ...r },
})

describe('relicChance', () => {
  it('is in [0, 1) and fixed by its arguments', () => {
    const v = relicChance(1, 2)
    expect(v).toBeGreaterThanOrEqual(0)
    expect(v).toBeLessThan(1)
    expect(relicChance(1, 2)).toBe(v)
    expect(relicChance(1, 3)).not.toBe(v)
  })
})

describe('pickRelic', () => {
  it('never a fixed or found one; undefined when every dig relic is found', () => {
    for (let seed = 1; seed <= 200; seed++)
      expect(['a', 'b']).toContain(pickRelic(seed, story(), TABLE))
    expect(pickRelic(1, story(['a']), TABLE)).toBe('b')
    expect(pickRelic(1, story(['a', 'b']), TABLE)).toBeUndefined()
    const allDig = RELICS.filter((r) => r.from === 'dig').map((r) => r.id)
    expect(pickRelic(1, story(allDig), RELICS)).toBeUndefined()
  })
  it('follows the weights (3:1)', () => {
    let a = 0
    for (let seed = 1; seed <= 4000; seed++) if (pickRelic(seed, story(), TABLE) === 'a') a++
    expect(a / 4000).toBeGreaterThan(0.72)
    expect(a / 4000).toBeLessThan(0.78)
  })
  it('the k-th find depends only on the seed and what is left', () =>
    expect(pickRelic(9, story(['rusty-spoon']), TABLE)).toBe(
      pickRelic(9, story(['calendar']), TABLE),
    ))
})

describe('rollBuildRelic', () => {
  const v = (artifacts: Artifact[], st?: StoryState): VillageState => {
    const s = createHomeVillage(4, JOIN_INPUT, R)
    return { ...s, home: { ...s.home, artifacts }, ...(st ? { story: st } : {}) }
  }
  const tree = (i: number): Artifact => ({ kind: 'tree', lane: 1, i, stock: 0, spent: 0 })
  it('no story or no new peak: the same state', () => {
    const bare = v([tree(0)])
    expect(rollBuildRelic(bare, rules({ onBuild: 1 }), TABLE).state).toBe(bare)
    const flat = v([tree(0)], story([], 1))
    expect(rollBuildRelic(flat, rules({ onBuild: 1 }), TABLE).state).toBe(flat)
  })
  it('a new peak with chance 0 only raises the peak', () => {
    const r = rollBuildRelic(v([tree(0), tree(1)], story([], 1)), rules({ onBuild: 0 }), TABLE)
    expect(r.relic).toBeUndefined()
    expect(r.state.story).toMatchObject({ peak: 2, relics: [], unseen: 0 })
  })
  it('a new peak with chance 1 finds the picked relic', () => {
    const before = v([tree(0), tree(1)], story([], 1))
    const r = rollBuildRelic(before, rules({ onBuild: 1 }), TABLE)
    expect(r.relic).toBe(pickRelic(before.home.seed, before.story!, TABLE))
    expect(r.state.story).toMatchObject({ peak: 2, relics: [r.relic], unseen: 1 })
  })
})

describe('stepVillage relics', () => {
  const RANGE = [0.05, 0.95] as const
  const ZERO = { idle: 0, walk: 0, sit: 0, sleep: 0, forage: 0, approach: 0 }
  const profile = (w: Partial<typeof ZERO> = {}): Profile => ({
    walkSpeed: 0.06,
    weights: { default: { ...ZERO, ...w }, night: { ...ZERO, ...w } },
    nocturnal: false,
  })
  const HOMEBODY = profile()
  const ENV: SimEnv = {
    phase: 'day',
    speed: 1,
    walkRangeOf: () => RANGE,
    profileOf: () => HOMEBODY,
    nocturnalOf: () => false,
    traitTable: validateTraitTable(traitsJson),
    rules: R,
    slotX: (i) => slotX(i, RANGE),
  }
  const withStory = (st: StoryState): VillageState => {
    const s = createHomeVillage(4, JOIN_INPUT, R)
    const artifacts: Artifact[] = [
      { kind: 'well', lane: 1, i: 2, stock: 1, spent: 12 },
      { kind: 'tree', lane: 1, i: 4, stock: 0, spent: 3 },
    ]
    return { ...s, home: { ...s.home, artifacts }, story: st }
  }
  const patch = (s: VillageState, p: Partial<Resident>): VillageState => ({
    ...s,
    residents: s.residents.map((r, i) => (i === 0 ? { ...r, ...p } : r)),
  })
  const peeker = (s: VillageState): VillageState =>
    patch(s, {
      state: 'peek',
      errand: { act: 'peek', at: { lane: 1, i: 2 } },
      stateT: 10,
      x: slotX(2, RANGE),
    })
  const forager = (s: VillageState): VillageState => patch(s, { state: 'forage', stateT: 10 })

  it('a peek that ends finds a relic when the story is live', () => {
    const s = peeker(withStory(story()))
    const { state, events } = stepVillage(
      s,
      16,
      { ...ENV, rules: rules({ onPeek: 1 }), relics: TABLE },
      mulberry32(1),
    )
    const relic = pickRelic(s.home.seed, s.story!, TABLE)
    expect(events).toContainEqual({ kind: 'relic', id: s.residents[0].id, relic })
    expect(state.story!.relics).toEqual([relic])
  })
  it('no env.relics or no story: no relic event, story untouched', () => {
    const s = peeker(withStory(story()))
    const r1 = stepVillage(s, 16, { ...ENV, rules: rules({ onPeek: 1 }) }, mulberry32(1))
    expect(r1.events.some((e) => e.kind === 'relic')).toBe(false)
    expect(r1.state.story).toBe(s.story)
    const r2 = stepVillage(
      peeker(createHomeVillage(4, JOIN_INPUT, R)),
      16,
      { ...ENV, rules: rules({ onPeek: 1 }), relics: TABLE },
      mulberry32(1),
    )
    expect(r2.events.some((e) => e.kind === 'relic')).toBe(false)
    expect(r2.state.story).toBeUndefined()
  })
  it('a live story with no find keeps the same story object', () => {
    const s = peeker(withStory(story()))
    const { state, events } = stepVillage(
      s,
      16,
      { ...ENV, rules: rules({ onPeek: 0 }), relics: TABLE },
      mulberry32(1),
    )
    expect(events.some((e) => e.kind === 'relic')).toBe(false)
    expect(state.story).toBe(s.story)
  })
  it('a forage that ends finds a relic with onForage 1', () => {
    const s = forager(withStory(story()))
    const { events } = stepVillage(
      s,
      16,
      { ...ENV, rules: rules({ onForage: 1 }), relics: TABLE },
      mulberry32(1),
    )
    expect(events.filter((e) => e.kind === 'relic')).toHaveLength(1)
  })
  it('the sim rng is never drawn for relics', () => {
    const run = (relics?: readonly RelicDef[]) => {
      const rng = mulberry32(9)
      let s = withStory(story())
      const env = {
        ...ENV,
        rules: rules({ onPeek: 1, onForage: 1 }),
        ...(relics ? { relics } : {}),
      }
      const trace: string[] = []
      for (let k = 0; k < 600; k++) {
        s = stepVillage(s, 250, env, rng).state
        trace.push(s.residents.map((r) => `${r.x.toFixed(6)}:${r.state}`).join(','))
      }
      return { trace, next: rng() }
    }
    expect(run(TABLE)).toEqual(run())
  })
})
