import { describe, expect, it } from 'vitest'
import economyJson from '../../../data/economy.json'
import artifactsJson from '../../../data/artifacts.json'
import {
  ARTIFACT_KINDS,
  costOf,
  inviteCost,
  validateRules,
} from '../../../src/domain/economy/Rules'
import { ECONOMY } from '../../../src/domain/sprites/catalog'
import { TEST_RULES as R } from './fixtures'

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
type Loose = Record<string, any>
const eco = () => structuredClone(economyJson) as Loose
const art = () => structuredClone(artifactsJson) as Loose

describe('rules values', () => {
  it('costOf repeats the last price', () => {
    expect([0, 1, 2, 3].map((n) => costOf(R, 'tree', n))).toEqual([3, 8, 15, 15])
    expect(costOf(R, 'den', 3)).toBe(5)
  })
  it('inviteCost grows per join', () => {
    expect(inviteCost(R, 0)).toBe(2)
    expect(inviteCost(R, 10)).toBe(12)
  })
  it('start and den', () => {
    expect(R.start).toEqual({ acorn: 8, glint: 0, heart: 0 })
    expect(R.artifacts.den.max).toBe(4)
    expect(R.artifacts.lantern.glow).toBe('lantern-glow')
  })
  it('lists six kinds', () => {
    expect(ARTIFACT_KINDS).toHaveLength(6)
  })
})

describe('real data files', () => {
  it('pass validation and have all kinds and 8 skins', () => {
    expect(() => validateRules(economyJson, artifactsJson)).not.toThrow()
    expect(Object.keys(ECONOMY.artifacts)).toEqual([...ARTIFACT_KINDS])
    expect(Object.keys(ECONOMY.skins)).toHaveLength(8)
  })
})

describe('validateRules rejects', () => {
  it('relics must be there and in 0..1', () => {
    const noRelics = eco()
    delete noRelics.relics
    expect(() => validateRules(noRelics, art())).toThrow('economy: relics must be an object')
    expect(() =>
      validateRules({ ...eco(), relics: { onBuild: 1.5, onPeek: 0, onForage: 0 } }, art()),
    ).toThrow('economy: relics.onBuild must be in 0..1')
  })
  it('each relic chance must be a number: a missing or misspelt key fails', () => {
    expect(() => validateRules({ ...eco(), relics: { onBuild: 0.1, onPeek: 0.1 } }, art())).toThrow(
      'economy: relics.onForage must be in 0..1',
    )
    expect(() =>
      validateRules({ ...eco(), relics: { onBuild: 0.1, onPeak: 0.1, onForage: 0.1 } }, art()),
    ).toThrow('economy: relics.onPeek must be in 0..1')
    expect(() =>
      validateRules({ ...eco(), relics: { onBuild: '0.1', onPeek: 0.1, onForage: 0.1 } }, art()),
    ).toThrow('economy: relics.onBuild must be in 0..1')
  })
  it('subtitles must be there and in 0..1', () => {
    const none = eco()
    delete none.subtitles
    expect(() => validateRules(none, art())).toThrow('economy: subtitles must be an object')
    expect(() => validateRules({ ...eco(), subtitles: { chance: 1.5 } }, art())).toThrow(
      'economy: subtitles.chance must be in 0..1',
    )
  })
  it('a negative value', () => {
    const e = eco()
    e.invite.base = -1
    expect(() => validateRules(e, art())).toThrow(/^economy:/)
  })
  it('a NaN-ish string-free infinity', () => {
    const e = eco()
    e.capacityMax = Infinity
    expect(() => validateRules(e, art())).toThrow(/^economy:/)
  })
  it('a missing kind in either file', () => {
    const e = eco()
    delete e.artifacts.well
    expect(() => validateRules(e, art())).toThrow(/^economy:/)
    const a = art()
    delete a.tunnel
    expect(() => validateRules(eco(), a)).toThrow(/^economy:/)
  })
  it('max < 1', () => {
    const a = art()
    a.den.max = 0
    expect(() => validateRules(eco(), a)).toThrow(/^economy:/)
  })
  it('everyMs <= 0', () => {
    const e = eco()
    e.artifacts.tree.stock.everyMs = 0
    expect(() => validateRules(e, art())).toThrow(/^economy:/)
  })
  it('sprites.length !== stages', () => {
    const a = art()
    a.den.stages = 2
    expect(() => validateRules(eco(), a)).toThrow(/^economy:/)
  })
  it('an empty cost list', () => {
    const e = eco()
    e.artifacts.bench.cost = []
    expect(() => validateRules(e, art())).toThrow(/^economy:/)
  })
  it('non-object input', () => {
    expect(() => validateRules(null, art())).toThrow(/^economy:/)
    const e = eco()
    e.artifacts = 3
    expect(() => validateRules(e, art())).toThrow(/^economy:/)
  })
})
