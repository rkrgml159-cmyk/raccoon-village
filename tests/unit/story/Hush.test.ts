import { describe, expect, it } from 'vitest'
import traitsJson from '../../../data/behavior/traits.json'
import { validateTraitTable } from '@domain/mind/Traits'
import { mulberry32 } from '@domain/rng'
import { createResident, type Resident } from '@domain/resident/Resident'
import type { Profile } from '@domain/resident/UtilityAI'
import { fromSnapshot, toSnapshot } from '@domain/save/Snapshot'
import { startDuet } from '@domain/social/Duets'
import { SPECIES } from '@domain/sprites/catalog'
import { isHushed, welcome } from '@domain/story/Hush'
import {
  createVillageState,
  stepVillage,
  type SimEnv,
  type VillageState,
} from '@domain/village/Simulation'

const BEAST = Object.keys(SPECIES).find((id) => id !== 'raccoon' && id !== 'human')!
const RANGE = [0.05, 0.95] as const
const ZERO = { idle: 0, walk: 0, sit: 0, sleep: 0, forage: 0, approach: 0 }
const PROFILE: Profile = {
  walkSpeed: 0.06,
  weights: { default: ZERO, night: ZERO },
  nocturnal: false,
}
const ENV: SimEnv = {
  phase: 'day',
  speed: 1,
  walkRangeOf: () => RANGE,
  profileOf: () => PROFILE,
  nocturnalOf: () => false,
  traitTable: validateTraitTable(traitsJson),
}
const JOINER = `${BEAST}-j5`

/** Chapter 3: raccoon-1 walking (0.2 -> 0.9), raccoon-2 asleep, a duet 3/4, the joiner walking in. */
function buildHushScene(beast: string): VillageState {
  const at = (r: Resident, p: Partial<Resident>): Resident => ({ ...r, ...p })
  const residents = [
    at(createResident('raccoon-1', 0.2), { state: 'walk', targetX: 0.9, stateT: 5000 }),
    at(createResident('raccoon-2', 0.4), { state: 'sleep', stateT: 9000 }),
    at(createResident('raccoon-3', 0.6), { state: 'duet', duetId: 'duet-0', stateT: 20_000 }),
    at(createResident('raccoon-4', 0.62), { state: 'duet', duetId: 'duet-0', stateT: 20_000 }),
    at(createResident(`${beast}-j5`, 0.95, { species: beast }), {
      state: 'walk',
      targetX: 0.5,
      stateT: 5000,
      facing: 'left',
    }),
  ]
  const s = createVillageState(residents, 3)
  const duet = { ...startDuet('duet-0', 'sitTogether', 'raccoon-3', 'raccoon-4', mulberry32(1)) }
  return {
    ...s,
    duets: [{ ...duet, durationMs: 20_000 }],
    nextDuetId: 1,
    realMs: 500,
    story: {
      chapter: 3,
      relics: ['rusty-spoon', 'calendar'],
      ch2At: 0,
      ch2Season: 'winter',
      peak: 3,
      firsts: { beast: false, human: false },
      unseen: 0,
    },
  }
}
const scene = (): VillageState => buildHushScene(BEAST)
const addResident = (s: VillageState, r: Resident): VillageState => ({
  ...s,
  residents: [...s.residents, r],
  minds: { ...s.minds, [r.id]: s.minds['raccoon-1'] },
})
const byId = (s: VillageState): Record<string, Resident> =>
  Object.fromEntries(s.residents.map((r) => [r.id, r]))

describe('welcome', () => {
  it('no story: nothing', () => {
    const s = { ...scene(), story: undefined }
    expect(welcome(s, JOINER).state).toBe(s)
  })
  it('the first beast hushes the village for 4 s', () => {
    const s = scene()
    const r = welcome(s, JOINER)
    expect(r.event).toEqual({ kind: 'join', id: JOINER })
    expect(r.state.hush).toEqual({ id: JOINER, until: s.realMs + 4000 })
    expect(r.state.story!.firsts).toEqual({ beast: true, human: false })
    expect(welcome(r.state, JOINER).state).toBe(r.state) // only once
  })
  it('a raccoon joiner: nothing', () => {
    const s = scene()
    expect(welcome(s, 'raccoon-1').state).toBe(s)
  })
  it('the first human after a beast', () => {
    const s = { ...scene(), story: { ...scene().story!, firsts: { beast: true, human: false } } }
    const withHuman = addResident(s, createResident('human-j6', 0.95, { species: 'human' }))
    expect(welcome(withHuman, 'human-j6').state.story!.firsts).toEqual({ beast: true, human: true })
  })
})

describe('the hush in stepVillage', () => {
  it('freezes the awake, lets the joiner, sleepers and duets go on, then lets go', () => {
    const h = welcome(scene(), JOINER).state
    const before = byId(h)
    const one = stepVillage(h, 1000, ENV, mulberry32(1)).state
    const after = byId(one)
    expect(after['raccoon-1']).toMatchObject({
      x: before['raccoon-1'].x,
      state: 'walk',
      stateT: 5000,
      facing: 'right',
    })
    expect(isHushed(one, after['raccoon-1'])).toBe(true)
    expect(after[JOINER].x).toBeLessThan(before[JOINER].x)
    expect(after['raccoon-2'].stateT).toBe(8000)
    expect(one.duets[0].t).toBeGreaterThan(h.duets[0].t)
    let s = one
    for (let k = 0; k < 3; k++) s = stepVillage(s, 1000, ENV, mulberry32(1)).state
    expect('hush' in s).toBe(false)
    const moved = stepVillage(s, 1000, ENV, mulberry32(1)).state
    expect(byId(moved)['raccoon-1'].x).not.toBe(before['raccoon-1'].x)
  })
  it('a village saved mid-hush opens without a hush and never hushes again (Review Focus 1)', () => {
    const h = welcome(scene(), JOINER).state
    const snap = toSnapshot(h, RANGE, 1)
    expect(JSON.stringify(snap)).not.toContain('hush')
    const back = fromSnapshot(snap, RANGE)
    expect(back.hush).toBeUndefined()
    expect(back.story!.firsts.beast).toBe(true)
    expect(welcome(back, JOINER).event).toBeUndefined()
    expect(back.residents.some((r) => isHushed(back, r))).toBe(false)
  })
  it('no need balloon over a hushed resident; it comes once the hush ends (spec 6, P3)', () => {
    const h0 = welcome(scene(), JOINER).state
    const m = h0.minds['raccoon-1']
    const h: VillageState = {
      ...h0,
      minds: {
        ...h0.minds,
        'raccoon-1': { ...m, needs: { ...m.needs, hunger: 0.95 }, iconShown: new Set() },
      },
    }
    const iconsOf = (events: { kind: string; id?: string }[]) =>
      events.filter((e) => e.kind === 'icon' && e.id === 'raccoon-1')
    let s = h
    for (let k = 0; k < 3; k++) {
      const r = stepVillage(s, 1000, ENV, mulberry32(1))
      expect(iconsOf(r.events)).toEqual([])
      s = r.state
    }
    const last = stepVillage(s, 1000, ENV, mulberry32(1)) // the hush ends in this step
    expect('hush' in last.state).toBe(false)
    expect(iconsOf(last.events)).toEqual([{ kind: 'icon', id: 'raccoon-1', icon: 'hunger' }])
  })
  it('the newcomer raises no need balloon during the hush; it does once the hush ends', () => {
    const h0 = welcome(scene(), JOINER).state
    const m = h0.minds[JOINER]
    const h: VillageState = {
      ...h0,
      minds: { ...h0.minds, [JOINER]: { ...m, needs: { ...m.needs, hunger: 0.95 } } },
    }
    const iconsOf = (events: { kind: string; id?: string }[]) =>
      events.filter((e) => e.kind === 'icon' && e.id === JOINER)
    let s = h
    for (let k = 0; k < 3; k++) {
      const r = stepVillage(s, 1000, ENV, mulberry32(1))
      expect(iconsOf(r.events)).toEqual([])
      s = r.state
    }
    const last = stepVillage(s, 1000, ENV, mulberry32(1))
    expect('hush' in last.state).toBe(false)
    expect(iconsOf(last.events)).toEqual([{ kind: 'icon', id: JOINER, icon: 'hunger' }])
  })

  /** The scene's duet made a makeUp of 3.5 s: it speaks at 2.5 s and ends with hearts at 3.5 s. */
  const withMakeUp = (s: VillageState): VillageState => ({
    ...s,
    duets: [
      {
        ...startDuet('duet-0', 'makeUp', 'raccoon-3', 'raccoon-4', mulberry32(1)),
        durationMs: 3500,
      },
    ],
  })
  // Five 700 ms steps: the duet ends at 3.5 s, the hush (until 4.5 s) is still on.
  const run = (s: VillageState) => {
    const events: { kind: string }[] = []
    for (let k = 0; k < 5; k++) {
      const r = stepVillage(s, 700, ENV, mulberry32(1))
      events.push(...r.events)
      s = r.state
    }
    return events
  }
  it('a duet that ends inside the hush raises no heart, anger or speech balloon', () => {
    const events = run(withMakeUp(welcome(scene(), JOINER).state))
    expect(events.some((e) => e.kind === 'duetEnd')).toBe(true)
    expect(events.filter((e) => e.kind === 'icon' || e.kind === 'speak')).toEqual([])
  })
  it('without a hush the same duet speaks and ends with hearts', () => {
    const events = run(withMakeUp(scene()))
    expect(events.filter((e) => e.kind === 'speak')).toHaveLength(1)
    expect(events.filter((e) => e.kind === 'icon')).toEqual(
      expect.arrayContaining([
        { kind: 'icon', id: 'raccoon-3', icon: 'heart' },
        { kind: 'icon', id: 'raccoon-4', icon: 'heart' },
      ]),
    )
  })
})
