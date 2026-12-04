import { describe, expect, it } from 'vitest'
import { TEST_RULES as R } from '../economy/fixtures'
import { SPECIES } from '@domain/sprites/catalog'
import { allVariants } from '@domain/sprites/SpriteRegistry'
import { resolveVariant } from '@domain/sprites/Palette'
import type { SkinSlot } from '@domain/homestead/Homestead'
import { sameSlot } from '@domain/homestead/Slots'
import type { SkinDef } from '@domain/skins/Skins'
import type { VillageInput } from '@domain/village/Village'
import { demoVillage } from '@domain/village/Demo'

const SLOTS: Record<string, SkinSlot> = {
  flower: 'head',
  sunglasses: 'head',
  hardhat: 'head',
  ribbon: 'neck',
  scarf: 'neck',
  candy: 'hand',
  handlamp: 'hand',
  backpack: 'back',
}
const skins: Record<string, SkinDef> = Object.fromEntries(
  Object.keys(R.skins).map((id) => [
    id,
    {
      id,
      slot: SLOTS[id],
      anchor: 'head',
      layer: 'above',
      rows: ['a'],
      colors: { a: '#ffffff' },
      rigs: {},
    },
  ]),
)

const input: VillageInput = {
  seed: 0,
  n: 0,
  species: SPECIES,
  variantsOf: (_id, sp) => allVariants(sp),
  bodyScaleOf: (id, v) => resolveVariant(SPECIES[id], v).bodyScale,
  halfWidthOf: () => 0.02,
}

describe('demoVillage', () => {
  const s = demoVillage(1, 12, input, R, skins)

  it('has every resident, all six kinds and dens of stage 1, 2 and 3', () => {
    expect(s.residents).toHaveLength(12)
    expect(Object.keys(s.minds)).toHaveLength(12)
    expect(new Set(s.home.artifacts.map((a) => a.kind)).size).toBe(6)
    const dens = s.home.artifacts.filter((a) => a.kind === 'den').map((a) => a.stage)
    expect([...dens].sort()).toEqual([1, 2, 3])
  })

  it('puts every artifact on its own slot within the limits, trees and well full', () => {
    const arts = s.home.artifacts
    arts.forEach((a, i) => arts.slice(i + 1).forEach((b) => expect(sameSlot(a, b)).toBe(false)))
    for (const a of arts) {
      const rule = R.artifacts[a.kind]
      expect(arts.filter((b) => b.kind === a.kind).length).toBeLessThanOrEqual(rule.max)
      if (rule.stock) expect(a.stock).toBe(rule.stock.max)
    }
  })

  it('unlocks all eight skins and dresses residents with them, one per slot', () => {
    expect(s.home.unlockedSkins).toHaveLength(8)
    const worn = Object.entries(s.home.skins).flatMap(([id, set]) => {
      expect(s.residents.some((r) => r.id === id)).toBe(true)
      for (const [slot, skin] of Object.entries(set)) expect(skins[skin].slot).toBe(slot)
      return Object.values(set)
    })
    expect([...worn].sort()).toEqual(Object.keys(R.skins).sort())
  })

  it('has plenty of every resource', () => {
    for (const v of Object.values(s.home.inventory)) expect(v).toBeGreaterThanOrEqual(99)
  })

  it('is deterministic', () => {
    expect(demoVillage(1, 12, input, R, skins)).toEqual(s)
  })
})
