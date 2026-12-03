import { describe, expect, it } from 'vitest'
import { ECONOMY, PARTS, RIGS, SKINS, SPECIES } from '../../../src/domain/sprites/catalog'
import { composeFrame } from '../../../src/domain/sprites/Compose'
import { parsePixelMap, SPRITE_ROLES } from '../../../src/domain/sprites/PixelMap'
import { resolveVariant } from '../../../src/domain/sprites/Palette'
import { defaultVariant } from '../../../src/domain/sprites/SpriteRegistry'
import type { SpriteState } from '../../../src/domain/sprites/types'
import { skinLayers, validateSkin } from '../../../src/domain/skins/Skins'
import type { SkinSet } from '../../../src/domain/homestead/Homestead'

const IDS = Object.keys(SKINS).sort()

function draw(species: string, variant: string, set: SkinSet, state: SpriteState, index = 0) {
  const sp = SPECIES[species]
  return composeFrame({
    rig: RIGS[sp.rig],
    state,
    index,
    variant: resolveVariant(sp, variant),
    parts: PARTS,
    skins: skinLayers(set, SKINS, sp.rig, species),
  })
}
const same = (a: { rgba: Uint8ClampedArray }, b: { rgba: Uint8ClampedArray }) =>
  a.rgba.every((v, i) => v === b.rgba[i])

describe('skin data', () => {
  it('has one file per skin in the economy', () => {
    expect(IDS).toEqual(Object.keys(ECONOMY.skins).sort())
  })

  it('validates against every rig', () => {
    expect(Object.keys(RIGS)).toHaveLength(6)
    for (const id of IDS) expect(validateSkin(SKINS[id], RIGS)).toBe(SKINS[id])
  })

  it('puts each skin in its spec 6 slot', () => {
    const slots = Object.fromEntries(IDS.map((id) => [id, SKINS[id].slot]))
    expect(slots).toEqual({
      flower: 'head',
      sunglasses: 'head',
      hardhat: 'head',
      ribbon: 'neck',
      scarf: 'neck',
      candy: 'hand',
      handlamp: 'hand',
      backpack: 'back',
    })
  })

  it('hides hand skins at least where the cane hides in sleep, shake and interactions', () => {
    for (const id of ['candy', 'handlamp']) {
      expect(SKINS[id].hide).toEqual(
        expect.arrayContaining(['sleep', 'shake', 'interact_a', 'interact_b']),
      )
    }
  })

  it.each(Object.keys(RIGS))('draws sunglasses on %s with a frame, not a lone lens', (rig) => {
    const def = SKINS.sunglasses
    const cells = (def.rigs[rig].rows ?? def.rows).join('')
    const count = (ch: string) => [...cells].filter((c) => c === ch).length
    // 'a' frame and arms, 'k' lens: more lens than frame reads as a coloured eye.
    expect(count('a')).toBeGreaterThanOrEqual(count('k'))
    expect(count('h')).toBe(1)
  })

  describe.each(Object.keys(SPECIES))('%s', (species) => {
    const variant = defaultVariant(SPECIES[species])
    const rig = RIGS[SPECIES[species].rig]

    it('puts sunglasses over at least one eye pixel on idle[0]', () => {
      const body = parsePixelMap(rig.frames.idle[0].rows, rig.size, SPRITE_ROLES)
      const worn = draw(species, variant, { head: 'sunglasses' }, 'idle')
      const bare = draw(species, variant, {}, 'idle')
      const covered = body.cells.filter(
        (role, k) =>
          (role === 'E' || role === 'P') &&
          worn.rgba.slice(k * 4, k * 4 + 4).join() !== bare.rgba.slice(k * 4, k * 4 + 4).join(),
      )
      expect(covered.length).toBeGreaterThan(0)
    })

    it.each(IDS)('shows %s on idle[0]', (id) => {
      const set = { [SKINS[id].slot]: id }
      expect(same(draw(species, variant, set, 'idle'), draw(species, variant, {}, 'idle'))).toBe(
        false,
      )
    })

    it('keeps the eyes clear of every skin but sunglasses', () => {
      for (const id of IDS.filter((s) => s !== 'sunglasses')) {
        const set = { [SKINS[id].slot]: id }
        for (const state of Object.keys(rig.frames) as SpriteState[]) {
          rig.frames[state].forEach((f, index) => {
            const body = parsePixelMap(f.rows, rig.size, SPRITE_ROLES)
            const worn = draw(species, variant, set, state, index)
            const bare = draw(species, variant, {}, state, index)
            body.cells.forEach((role, k) => {
              if (role !== 'E' && role !== 'P') return
              const at = worn.rgba.slice(k * 4, k * 4 + 4).join()
              expect(at, `${id} ${state}[${index}] eye ${k}`).toBe(
                bare.rgba.slice(k * 4, k * 4 + 4).join(),
              )
            })
          })
        }
      }
    })
  })

  it('drops the elder cane for a hand skin and keeps it otherwise', () => {
    const elder = 'skin-1|elder|short|none|elder'
    const adult = 'skin-1|adult|short|none|elder'
    for (const state of ['idle', 'walk'] as SpriteState[]) {
      const hand = { hand: 'candy' }
      expect(same(draw('human', elder, hand, state), draw('human', adult, hand, state))).toBe(true)
      const head = { head: 'flower' }
      expect(same(draw('human', elder, head, state), draw('human', adult, head, state))).toBe(false)
    }
  })
})
