import { expect, it } from 'vitest'
import { TEST_RULES as R } from '../economy/fixtures'
import { applyAction, type ActionCtx, type HomeAction } from '@domain/homestead/DecorMenu'
import type { Artifact } from '@domain/homestead/Homestead'
import { slotX } from '@domain/homestead/Slots'
import { createResident } from '@domain/resident/Resident'
import { profileFor } from '@domain/resident/UtilityAI'
import { BEHAVIOR_TRAITS, RELICS, SPECIES } from '@domain/sprites/catalog'
import { allVariants } from '@domain/sprites/SpriteRegistry'
import { resolveVariant } from '@domain/sprites/Palette'
import { HUSH_MS } from '@domain/story/Hush'
import { pickRelic } from '@domain/story/Relics'
import { CH3_AFTER_MS, ensureStory, type StoryClock } from '@domain/story/Story'
import { settleAction, tickStory } from '@domain/story/StoryActions'
import { createHomeVillage, invite, type JoinInput } from '@domain/village/Joining'
import type { SimEnv, VillageState } from '@domain/village/Simulation'

const RANGE = [0.05, 0.95] as const
const JOIN_INPUT: JoinInput = {
  species: SPECIES,
  variantsOf: (_id, sp) => allVariants(sp),
  bodyScaleOf: (id, v) => resolveVariant(SPECIES[id], v).bodyScale,
}
const ENV: SimEnv = {
  phase: 'day',
  speed: 1,
  walkRangeOf: () => RANGE,
  profileOf: (sp) => profileFor(SPECIES[sp]),
  nocturnalOf: (sp) => SPECIES[sp].nocturnal ?? false,
  traitTable: BEHAVIOR_TRAITS,
  rules: R,
  slotX: (i) => slotX(i, RANGE),
}
const ACTION_CTX: ActionCtx = { rules: R, join: JOIN_INPUT, env: ENV, skins: {} }

const CLOCK: StoryClock = { now: 1_780_000_000_000, season: 'winter' }
const CTX = {
  rules: { ...R, relics: { onBuild: 0, onPeek: 0, onForage: 0 } },
  relics: RELICS,
  slotX: (i: number) => slotX(i, RANGE),
}
const CTX1 = { ...CTX, rules: { ...R, relics: { onBuild: 1, onPeek: 0, onForage: 0 } } }

const richHome = (seed: number): VillageState => {
  const s = createHomeVillage(seed, JOIN_INPUT, R)
  return { ...s, home: { ...s.home, inventory: { ...s.home.inventory, acorn: 999, heart: 999 } } }
}
const fresh = (): VillageState => ensureStory(richHome(5), CLOCK)
const act = (v: VillageState, a: HomeAction): VillageState => applyAction(v, a, ACTION_CTX)
const settleAll = (v: VillageState, actions: HomeAction[], ctx: typeof CTX): VillageState =>
  actions.reduce((s, a) => settleAction(s, act(s, a), a, CLOCK, ctx).state, v)
const threeResidents = (v: VillageState, xs: number[], o: { hidden: number }): VillageState => {
  const residents = xs.map((x, k) => {
    const r = createResident(`raccoon-${k + 1}`, x)
    return k === o.hidden ? { ...r, state: 'sleep' as const, hidden: true } : r
  })
  const mind = v.minds[v.residents[0].id]
  return {
    ...v,
    residents,
    minds: Object.fromEntries(residents.map((r) => [r.id, mind])),
  }
}
/** Seed 7, two dens of stage 3, heart 999, story chapter 2, two raccoons already invited. */
const chapter2WithTwoRaccoonJoins = (): VillageState => {
  const den = (i: number): Artifact => ({ kind: 'den', lane: 0, i, stage: 3, spent: 0 })
  const s0 = richHome(7)
  let s: VillageState = {
    ...s0,
    home: { ...s0.home, artifacts: [den(0), den(1)] },
    story: {
      chapter: 2,
      relics: ['rusty-spoon'],
      ch2At: CLOCK.now,
      ch2Season: 'winter',
      peak: 6,
      firsts: { beast: false, human: false },
      unseen: 0,
    },
  }
  for (let n = 0; n < 2; n++) {
    const r = invite(s, JOIN_INPUT, ENV, R)
    if (typeof r === 'string') throw new Error(`invite refused: ${r}`)
    s = r.state
  }
  expect(s.residents.map((r) => r.species)).toEqual(['raccoon', 'raccoon', 'raccoon'])
  return s
}

it('no story or a refused action: nothing', () => {
  const bare = richHome(5)
  const next = act(bare, { a: 'build', kind: 'den', at: { lane: 0, i: 0 } })
  expect(
    settleAction(bare, next, { a: 'build', kind: 'den', at: { lane: 0, i: 0 } }, CLOCK, CTX),
  ).toEqual({ state: next, events: [] })
  const v = fresh()
  expect(settleAction(v, v, { a: 'invite' }, CLOCK, CTX).events).toEqual([])
})
it('the first den: chapter 1 and the spoon over the nearest resident', () => {
  const v = fresh()
  const a: HomeAction = { a: 'build', kind: 'den', at: { lane: 0, i: 0 } }
  const r = settleAction(v, act(v, a), a, CLOCK, CTX)
  expect(r.events).toEqual([
    { kind: 'chapter', to: 1 },
    { kind: 'relic', relic: 'rusty-spoon', by: v.residents[0].id },
  ])
  expect(r.state.story).toMatchObject({ chapter: 1, peak: 1 })
})
it('a tree with onBuild 1 finds the picked dig relic; moving finds nothing; rebuilding a removed tree finds nothing', () => {
  let v = settleAll(fresh(), [{ a: 'build', kind: 'den', at: { lane: 0, i: 0 } }], CTX)
  const a: HomeAction = { a: 'build', kind: 'tree', at: { lane: 1, i: 2 } }
  const want = pickRelic(v.home.seed, { ...v.story!, peak: 2 }, RELICS)
  const r = settleAction(v, act(v, a), a, CLOCK, CTX1)
  expect(r.events).toEqual([{ kind: 'relic', relic: want, by: expect.any(String) }])
  v = r.state
  const mv: HomeAction = { a: 'move', from: { lane: 1, i: 2 }, to: { lane: 1, i: 3 } }
  expect(settleAction(v, act(v, mv), mv, CLOCK, CTX1).events).toEqual([])
  const rm: HomeAction = { a: 'remove', at: { lane: 1, i: 2 } }
  v = settleAction(v, act(v, rm), rm, CLOCK, CTX1).state
  const again = settleAction(v, act(v, a), a, CLOCK, CTX1)
  expect(again.events).toEqual([])
})
it('by: the awake resident nearest the slot', () => {
  // residents at x 0.1, 0.8 and a hidden one at 0.86; slot i 4 is at x 0.86
  const v = threeResidents(fresh(), [0.1, 0.8, 0.86], { hidden: 2 })
  const a: HomeAction = { a: 'build', kind: 'den', at: { lane: 0, i: 4 } }
  const relic = settleAction(v, act(v, a), a, CLOCK, CTX).events.find((e) => e.kind === 'relic')
  expect(relic).toMatchObject({ by: v.residents[1].id })
})
it('the well on chapter 1: chapter 2 from now', () => {
  const v = settleAll(fresh(), [{ a: 'build', kind: 'den', at: { lane: 0, i: 0 } }], CTX)
  const a: HomeAction = { a: 'build', kind: 'well', at: { lane: 2, i: 3 } }
  const r = settleAction(v, act(v, a), a, CLOCK, CTX)
  expect(r.events).toEqual([{ kind: 'chapter', to: 2 }])
  expect(r.state.story).toMatchObject({ chapter: 2, ch2At: CLOCK.now, ch2Season: 'winter' })
})
it('an invite of the first beast hushes and says join', () => {
  const v = chapter2WithTwoRaccoonJoins()
  const r = settleAction(v, act(v, { a: 'invite' }), { a: 'invite' }, CLOCK, CTX)
  const id = r.state.residents.at(-1)!.id
  expect(r.events).toEqual([{ kind: 'join', id }])
  expect(r.state.hush).toEqual({ id, until: v.realMs + HUSH_MS })
})
it('two chapters in one tick come one per tick (Review Focus 4)', () => {
  const dig = RELICS.filter((r) => r.from === 'dig').map((r) => r.id)
  const v = {
    ...fresh(),
    story: {
      chapter: 2 as const,
      relics: ['rusty-spoon', ...dig.slice(0, 9)],
      ch2At: CLOCK.now,
      ch2Season: 'winter' as const,
      peak: 2,
      firsts: { beast: false, human: false },
      unseen: 0,
    },
  }
  const later = { now: CLOCK.now + CH3_AFTER_MS, season: 'winter' as const }
  const t1 = tickStory(v, later)
  expect(t1.events.filter((e) => e.kind === 'chapter')).toEqual([{ kind: 'chapter', to: 3 }])
  expect(t1.events).toContainEqual({ kind: 'relic', relic: 'calendar', by: v.residents[0].id })
  const t2 = tickStory(t1.state, later)
  expect(t2.events.filter((e) => e.kind === 'chapter')).toEqual([{ kind: 'chapter', to: 4 }])
  expect(tickStory(t2.state, later).events).toEqual([])
})
it('the first den that also digs: the build roll first, then the chapter and its spoon (order deliberate)', () => {
  const v = fresh()
  const a: HomeAction = { a: 'build', kind: 'den', at: { lane: 0, i: 0 } }
  const r = settleAction(v, act(v, a), a, CLOCK, CTX1)
  const by = v.residents[0].id
  const dig = r.state.story!.relics[0]
  expect(dig).not.toBe('rusty-spoon')
  expect(r.events).toEqual([
    { kind: 'relic', relic: dig, by },
    { kind: 'chapter', to: 1 },
    { kind: 'relic', relic: 'rusty-spoon', by },
  ])
  expect(r.state.story).toMatchObject({ chapter: 1, relics: [dig, 'rusty-spoon'], unseen: 2 })
})
it('no change: settleAction and tickStory hand back the very same state', () => {
  const v = settleAll(fresh(), [{ a: 'build', kind: 'den', at: { lane: 0, i: 0 } }], CTX)
  const mv: HomeAction = { a: 'move', from: { lane: 0, i: 0 }, to: { lane: 0, i: 1 } }
  const moved = act(v, mv)
  expect(moved).not.toBe(v)
  expect(settleAction(v, moved, mv, CLOCK, CTX).state).toBe(moved)
  expect(tickStory(v, CLOCK).state).toBe(v)
})
