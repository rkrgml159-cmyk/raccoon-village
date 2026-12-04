import Phaser from 'phaser'
import type { SkinSet } from '@domain/homestead/Homestead'
import { skinKey, skinLayers, type SkinDef } from '@domain/skins/Skins'
import { SKINS } from '@domain/sprites/catalog'
import { composeFrame } from '@domain/sprites/Compose'
import { resolveVariant } from '@domain/sprites/Palette'
import { animKey, type Registry } from '@domain/sprites/SpriteRegistry'
import type { SpriteState } from '@domain/sprites/types'
import { STATES } from '@domain/sprites/validateRig'

/**
 * Uploads composed pixel-map frames as Phaser textures and registers their animations.
 * Each species|variant|skin set is composed once and cached by key (no per-frame work).
 */
export class SpriteBank {
  /** What each composed look was made from (variant ids contain '|', so ids are not parsed). */
  private readonly done = new Map<
    string,
    { species: string; variant: string; states: readonly SpriteState[]; skin: string }
  >()

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly registry: Registry,
    private readonly skins: Record<string, SkinDef> = SKINS,
  ) {}

  /** `skin` is `skinKey(set)`; '' or none is the plain texture. */
  textureKey(
    species: string,
    variant: string,
    state: SpriteState,
    index: number,
    skin?: string,
  ): string {
    return `${animKey(species, variant, state, skin)}:${index}`
  }

  frameSize(species: string): [number, number] {
    return this.registry.rigs[this.registry.species[species].rig].size
  }

  ensure(
    species: string,
    variant: string,
    states: readonly SpriteState[] = STATES,
    set?: SkinSet,
  ): void {
    const skin = skinKey(set)
    const id = `${species}|${variant}|${states.join(',')}${skin ? `|${skin}` : ''}`
    if (this.done.has(id)) return
    const { rigs, parts, species: all } = this.registry
    const sp = all[species]
    const rig = rigs[sp.rig]
    const resolved = resolveVariant(sp, variant)
    const skins = skinLayers(set, this.skins, sp.rig, species)
    for (const state of states) {
      const frames = rig.frames[state]
      frames.forEach((_f, index) => {
        const key = this.textureKey(species, variant, state, index, skin)
        if (this.scene.textures.exists(key)) return
        const { w, h, rgba } = composeFrame({ rig, state, index, variant: resolved, parts, skins })
        const tex = this.scene.textures.createCanvas(key, w, h)
        if (!tex) throw new Error(`cannot create texture ${key}`)
        tex
          .getContext()
          .putImageData(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0)
        tex.refresh()
        tex.setFilter(Phaser.Textures.FilterMode.NEAREST)
      })
      const ak = animKey(species, variant, state, skin)
      if (!this.scene.anims.exists(ak)) {
        this.scene.anims.create({
          key: ak,
          frames: frames.map((_f, index) => ({
            key: this.textureKey(species, variant, state, index, skin),
          })),
          frameRate: rig.frameRate[state],
          repeat: -1,
        })
      }
    }
    this.done.set(id, { species, variant, states, skin })
  }

  /**
   * Frees the textures and animations of skin sets nobody wears any more. `worn` holds
   * `lookKey(species, variant, skinKey)` of every resident; looks without a skin always stay.
   */
  releaseUnused(worn: ReadonlySet<string>): void {
    for (const [id, { species, variant, states, skin }] of [...this.done]) {
      if (!skin || worn.has(lookKey(species, variant, skin))) continue
      const rig = this.registry.rigs[this.registry.species[species].rig]
      for (const state of states) {
        this.scene.anims.remove(animKey(species, variant, state, skin))
        rig.frames[state].forEach((_f, index) => {
          const key = this.textureKey(species, variant, state, index, skin)
          if (this.scene.textures.exists(key)) this.scene.textures.remove(key)
        })
      }
      this.done.delete(id)
    }
  }
}

/** Identifies one resident look for `SpriteBank.releaseUnused`. */
export const lookKey = (species: string, variant: string, skin: string): string =>
  `${species}|${variant}|${skin}`
