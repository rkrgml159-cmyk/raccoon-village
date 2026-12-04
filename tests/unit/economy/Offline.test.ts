import { describe, expect, it } from 'vitest'
import { TEST_RULES } from './fixtures'
import { applyOffline, elapsedSince, offlineReward } from '@domain/economy/Offline'
import type { EconomyRules } from '@domain/economy/Rules'
import { regenStock, type Artifact, type Homestead } from '@domain/homestead/Homestead'
import { mulberry32 } from '@domain/rng'
import { createResident } from '@domain/resident/Resident'
import { createVillageState, type VillageState } from '@domain/village/Simulation'

const R = TEST_RULES
const H = 3_600_000
const RATES: EconomyRules = {
  ...R,
  offline: {
    ...R.offline,
    acornPerTreeHour: 3,
    acornPerResidentHour: 2,
    glintPerWellHour: 1,
    glintPerResidentHour: 0.5,
    heartPerResidentHour: 0.5,
  },
}

const tree = (i: number, stock = 0): Artifact => ({ kind: 'tree', lane: 0, i, stock, spent: 3 })
const well = (i: number, stock = 0): Artifact => ({ kind: 'well', lane: 1, i, stock, spent: 12 })
const den = (i: number): Artifact => ({ kind: 'den', lane: 2, i, stage: 1, spent: 5 })

function village(n: number, artifacts: Artifact[]): VillageState {
  const s = createVillageState(
    Array.from({ length: n }, (_, i) => createResident(`r${i}`, 0.1 + i * 0.1)),
    7,
  )
  s.home = { ...s.home, artifacts, inventory: { acorn: 5, glint: 1, heart: 2 } }
  return s
}
const homeOf = (artifacts: Artifact[]): Homestead => village(0, artifacts).home

describe('elapsedSince', () => {
  const t = 1_700_000_000_000
  it('is 0 below minMs, then the gap, capped at capMs', () => {
    expect(elapsedSince(t, t + 59_999, R)).toBe(0)
    expect(elapsedSince(t, t + 60_000, R)).toBe(60_000)
    expect(elapsedSince(t, t + 9 * H, R)).toBe(28_800_000)
  })
  it('is 0 when the clock went back or a time is not finite', () => {
    expect(elapsedSince(t, t - 120_000, R)).toBe(0)
    for (const [a, b] of [
      [NaN, t],
      [t, NaN],
      [Infinity, t],
      [t, Infinity],
      [-Infinity, t],
    ])
      expect(elapsedSince(a, b, R)).toBe(0)
  })
})

describe('offlineReward', () => {
  const home = homeOf([tree(0), tree(1), well(2), den(3)])
  it('takes the smaller of buildings and residents per hour, floored', () => {
    expect(offlineReward(home, 3, 2 * H, RATES)).toEqual({ acorn: 12, glint: 2, heart: 3 })
  })
  it('one resident earns no hearts; no tree earns no acorns; no time earns nothing', () => {
    expect(offlineReward(home, 1, 2 * H, RATES).heart).toBe(0)
    expect(offlineReward(homeOf([well(2)]), 3, 2 * H, RATES).acorn).toBe(0)
    expect(offlineReward(home, 3, 0, RATES)).toEqual({ acorn: 0, glint: 0, heart: 0 })
    expect(offlineReward(home, 3, NaN, RATES)).toEqual({ acorn: 0, glint: 0, heart: 0 })
    expect(offlineReward(home, 3, -H, RATES)).toEqual({ acorn: 0, glint: 0, heart: 0 })
  })
})

describe('applyOffline', () => {
  const arts = [tree(0, 0.4), tree(1, 2.5), well(2, 0), den(3)]

  it('adds the reward and refills tree and well stock, without touching the input', () => {
    const s = village(3, arts)
    const before = structuredClone(s.home)
    const { state, reward } = applyOffline(s, 2 * H, RATES, mulberry32(1))
    expect(reward).toEqual({ acorn: 12, glint: 2, heart: 3 })
    expect(state.home.inventory).toEqual({ acorn: 17, glint: 3, heart: 5 })
    expect(state.home.artifacts.map((a) => a.stock)).toEqual([3, 3, 2, undefined])
    expect(s.home).toEqual(before)
    expect(state.simMs).toBe(s.simMs)
    expect(state.realMs).toBe(s.realMs)
  })

  it('time away ages the pair-heart cooldowns by the same time', () => {
    const s = village(3, arts)
    s.home = { ...s.home, heartAt: { 'r0|r1': 100, 'r1|r2': -50 } }
    const { state } = applyOffline(s, 2 * H, RATES, mulberry32(1))
    expect(state.home.heartAt).toEqual({ 'r0|r1': 100 - 2 * H, 'r1|r2': -50 - 2 * H })
    expect(s.home.heartAt).toEqual({ 'r0|r1': 100, 'r1|r2': -50 })
  })

  it('a one-minute absence refills stock only as much as one minute of play', () => {
    const s = village(3, arts)
    const { state } = applyOffline(s, 60_000, RATES, mulberry32(1))
    const played = regenStock(s.home, 60_000, RATES)
    expect(state.home.artifacts.map((a) => a.stock)).toEqual(played.artifacts.map((a) => a.stock))
    expect(state.home.artifacts[0].stock).toBeLessThan(3)
    expect(state.home.artifacts[2].stock).toBeLessThan(2)
  })

  it('a long absence fills tree and well stock', () => {
    const { state } = applyOffline(village(3, arts), H, RATES, mulberry32(1))
    expect(state.home.artifacts.map((a) => a.stock)).toEqual([3, 3, 2, undefined])
  })

  it('many short absences never refill faster than staying in the village', () => {
    const n = 20
    let away = village(3, arts)
    for (let k = 0; k < n; k++) away = applyOffline(away, 60_000, RATES, mulberry32(k)).state
    const stayed = regenStock(village(3, arts).home, n * 60_000, RATES)
    away.home.artifacts.forEach((a, i) =>
      expect(a.stock ?? 0).toBeLessThanOrEqual((stayed.artifacts[i].stock ?? 0) + 1e-9),
    )
  })

  it('no time or a bad time returns the same state', () => {
    const s = village(3, arts)
    for (const t of [0, -H, NaN, Infinity]) {
      const r = applyOffline(s, t, RATES, mulberry32(1))
      expect(r.state).toBe(s)
      expect(r.reward).toEqual({ acorn: 0, glint: 0, heart: 0 })
    }
  })

  it('rerolls needs into [0.2, 0.6] after rerollNeedsMs, keeps them before', () => {
    const s = village(4, arts)
    for (const m of Object.values(s.minds))
      m.needs = { hunger: 0.95, sleepy: 0.95, bored: 0.95, lonely: 0.95 }
    const away = applyOffline(s, 30 * 60_000, R, mulberry32(2)).state
    for (const m of Object.values(away.minds))
      for (const v of Object.values(m.needs)) {
        expect(v).toBeGreaterThanOrEqual(0.2)
        expect(v).toBeLessThanOrEqual(0.6)
      }
    expect(s.minds.r0.needs.hunger).toBe(0.95)
    const brief = applyOffline(s, 29 * 60_000, R, mulberry32(2)).state
    for (const id of Object.keys(s.minds)) expect(brief.minds[id].needs).toEqual(s.minds[id].needs)
  })

  it('relations decay by the elapsed time, on a copy', () => {
    const s = village(3, arts)
    s.relations.add('r0', 'r1', 0.5)
    s.relations.add('r1', 'r2', -0.4)
    const want = s.relations.clone()
    want.decay(8 * H)
    const r = applyOffline(s, 8 * H, R, mulberry32(3)).state
    expect(r.relations.snapshot()).toEqual(want.snapshot())
    expect(r.relations.get('r0', 'r1')).toBeLessThan(0.5)
    expect(s.relations.get('r0', 'r1')).toBe(0.5)
  })
})
