import Phaser from 'phaser'
import type { EconomyRules } from '@domain/economy/Rules'
import { composeArtifact, type ArtifactSprite } from '@domain/homestead/ArtifactSprite'
import { stashLevel, type Homestead } from '@domain/homestead/Homestead'
import { SLOT_COLS, slotKey, slotX, stashX, type SlotRef } from '@domain/homestead/Slots'
import type { Resident } from '@domain/resident/Resident'
import type { FrameBuffer } from '@domain/sprites/Compose'
import { composeIcon, type IconDef } from '@domain/sprites/Icon'
import type { SceneDef } from '@domain/sprites/types'
import type { Phase, Season } from '@domain/time/DateContext'
import { LANES } from '@domain/village/Lanes'
import { artifactScale, clampArtifactX, spriteScale } from '../spriteScale'

const FADE_MS = 250
const STASH_Y = 0.77
const STASH_DEPTH = 1999
/** The stash stands between lanes 1 and 2; it is drawn at the middle lane's scale. */
const STASH_LANE = 1
const GLOW_PHASES: readonly Phase[] = ['dusk', 'night']
/** The glow lights up the lamp: the centre of these fixed roles in the base picture. */
const LIGHT_ROLES = ['L', 'l']
const GLOW_ALPHA = 0.55
/** Lamp light sits over every resident and under the front forest (depth 1,000,000). */
export const GLOW_DEPTH = 999_000
/** Untinted: a lit lamp building shows in its own colours. */
const NO_TINT = 0xffffff
/** Same size and font as the bubble icons, just under the bubbles. */
const ICON_FONT = '"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif'
const ICON_PX = 18
const ICON_DEPTH = 1_999_999
const ICON_GAP = 4
/** A carried load drawn at this share of the carrier's lane scale (full size hid small animals). */
const LOAD_SCALE = 0.6

/** Uploads `make()` once under `key` (NEAREST); later calls reuse the texture. */
export function bufferTexture(scene: Phaser.Scene, key: string, make: () => FrameBuffer): string {
  if (scene.textures.exists(key)) return key
  const { w, h, rgba } = make()
  const tex = scene.textures.createCanvas(key, w, h)
  if (!tex) throw new Error(`cannot create texture ${key}`)
  tex.getContext().putImageData(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0)
  tex.refresh()
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST)
  return key
}

/** World point to screen pixels through the main camera (valid from the first frame). */
function toScreen(cam: Phaser.Cameras.Scene2D.Camera, x: number, y: number): [number, number] {
  return [
    (x - cam.scrollX - cam.width / 2) * cam.zoom + cam.width / 2,
    (y - cam.scrollY - cam.height / 2) * cam.zoom + cam.height / 2,
  ]
}

function fadeIn(scene: Phaser.Scene, obj: Phaser.GameObjects.Image): void {
  obj.setAlpha(0)
  scene.tweens.add({ targets: obj, alpha: 1, duration: FADE_MS })
}

interface Placed {
  kind: string
  img: Phaser.GameObjects.Image
  tex: string
  glow?: Phaser.GameObjects.Image
  zz?: Phaser.GameObjects.Text
  /** Tint last painted on `img`. */
  tint?: number
}

export interface HomesteadView {
  home: Homestead
  visible: readonly [number, number]
  view: { width: number; height: number }
  season: Season
  phase: Phase
  /** slotKey of dens with a resident asleep inside. */
  sleepers: ReadonlySet<string>
  /** What the stash pile shows (inventory minus loads still being carried). */
  stash: { acorn: number; glint: number }
  /** Glyph drawn over a den with a sleeper. */
  sleepy: string
  /** Night grey for buildings, stash and glint (`actorTint`). */
  tint: number
  /** Portrait phone: buildings at the residents' scale, kept inside the screen's left and right. */
  portrait: boolean
}

/**
 * Buildings on their slots and the stash pile. Each (picture, season) is composed once; `sync`
 * may run every frame and only creates objects for buildings it has not drawn yet.
 */
export class HomesteadLayer {
  private readonly placed = new Map<string, Placed>()
  private stash?: Phaser.GameObjects.Image
  private glint?: Phaser.GameObjects.Image
  /** Tint last painted on the stash and glint. */
  private stashTint?: number
  private first = true

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly sprites: Record<string, ArtifactSprite>,
    private readonly rules: EconomyRules,
    private readonly palettes: SceneDef['palettes'],
  ) {}

  sync(v: HomesteadView): void {
    const { view, visible } = v
    const column = ((visible[1] - visible[0]) / SLOT_COLS) * view.width
    const seen = new Set<string>()
    for (const a of v.home.artifacts) {
      const key = slotKey(a)
      seen.add(key)
      const rule = this.rules.artifacts[a.kind]
      const id = rule.sprites[(a.stage ?? 1) - 1]
      const def = this.sprites[id]
      const tex = this.texture(id, v.season)
      let p = this.placed.get(key)
      if (p && p.kind !== a.kind) {
        this.drop(key)
        p = undefined
      }
      if (!p) {
        p = { kind: a.kind, img: this.scene.add.image(0, 0, tex), tex }
        if (!this.first) fadeIn(this.scene, p.img)
        this.placed.set(key, p)
      } else if (p.tex !== tex) {
        p.img.setTexture(tex)
        p.tex = tex
      }
      const scale = artifactScale(LANES[a.lane].scale, view, column, v.portrait)
      let px = slotX(a.i, visible) * view.width
      if (v.portrait) {
        // The visible range is the whole screen width: clamp within it, in world units.
        const left = visible[0] * view.width
        const span = (visible[1] - visible[0]) * view.width
        px = left + clampArtifactX(px - left, def.size[0] * scale, span)
      }
      const py = LANES[a.lane].y * view.height
      // Overlapping buildings of one lane: the right one is drawn in front.
      const depth = a.lane * 1000 + py - 1 + a.i * 0.01
      p.img
        .setOrigin(0.5, (def.ground + 1) / def.size[1])
        .setPosition(px, py)
        .setScale(scale)
        .setDepth(depth)
      const lit = this.syncGlow(p, rule.glow, v.phase, def, px, py, scale)
      const tint = lit ? NO_TINT : v.tint
      if (p.tint !== tint) {
        p.img.setTint(tint)
        p.tint = tint
      }
      this.syncSleepy(p, v.sleepers.has(key) ? v.sleepy : undefined)
    }
    for (const key of [...this.placed.keys()]) if (!seen.has(key)) this.drop(key)
    this.syncStash(v)
    this.first = false
  }

  /** Screen rectangle of the building on `at`, or undefined when the slot is empty. */
  boundsOf(at: SlotRef): { x: number; y: number; w: number; h: number } | undefined {
    const p = this.placed.get(slotKey(at))
    if (!p) return undefined
    const b = p.img.getBounds()
    const cam = this.scene.cameras.main
    const [x, y] = toScreen(cam, b.x, b.y)
    return { x, y, w: b.width * cam.zoom, h: b.height * cam.zoom }
  }

  destroy(): void {
    for (const key of [...this.placed.keys()]) this.drop(key)
    this.stash?.destroy()
    this.glint?.destroy()
    this.stash = undefined
    this.glint = undefined
  }

  /** Texture of picture `id` in `season` (composed once). */
  texture(id: string, season: Season): string {
    return bufferTexture(this.scene, `art:${id}:${season}`, () =>
      composeArtifact(this.sprites[id], this.palettes[season]),
    )
  }

  private syncGlow(
    p: Placed,
    glowId: string | undefined,
    phase: Phase,
    base: ArtifactSprite,
    px: number,
    py: number,
    scale: number,
  ): boolean {
    if (!glowId || !GLOW_PHASES.includes(phase)) {
      p.glow?.setVisible(false)
      return false
    }
    if (!p.glow) {
      // Season does not matter: the glow is fixed colours only.
      const tex = this.texture(glowId, 'summer')
      p.glow = this.scene.add
        .image(0, 0, tex)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(GLOW_ALPHA)
    }
    const [lx, ly] = lightCentre(base)
    p.glow
      .setVisible(true)
      .setScale(scale)
      .setPosition(px + (lx - base.size[0] / 2) * scale, py + (ly - base.ground - 1) * scale)
      .setDepth(GLOW_DEPTH)
    return true
  }

  private syncSleepy(p: Placed, glyph: string | undefined): void {
    if (glyph === undefined) {
      p.zz?.setVisible(false)
      return
    }
    p.zz ??= this.scene.add
      .text(0, 0, glyph, { fontFamily: ICON_FONT, fontSize: `${ICON_PX}px` })
      .setOrigin(0.5, 1)
      .setDepth(ICON_DEPTH)
    const top = p.img.y - p.img.displayHeight * p.img.originY
    p.zz.setPosition(p.img.x, top - ICON_GAP).setVisible(true)
  }

  private syncStash(v: HomesteadView): void {
    const { view } = v
    const level = stashLevel(v.stash.acorn, this.rules.stashLevels)
    const tex = this.texture(`stash-${level}`, v.season)
    const def = this.sprites[`stash-${level}`]
    const x = stashX(v.visible) * view.width
    const y = STASH_Y * view.height
    const scale = spriteScale(LANES[STASH_LANE].scale, view)
    this.stash ??= this.scene.add.image(0, 0, tex)
    if (this.stashTint !== v.tint) {
      this.stash.setTint(v.tint)
      this.glint?.setTint(v.tint)
      this.stashTint = v.tint
    }
    this.stash
      .setTexture(tex)
      .setOrigin(0.5, (def.ground + 1) / def.size[1])
      .setPosition(x, y)
      .setScale(scale)
      .setDepth(STASH_DEPTH)
    const shine = v.stash.glint >= 1
    if (!shine) {
      this.glint?.setVisible(false)
      return
    }
    const g = this.sprites['stash-glint']
    this.glint ??= this.scene.add.image(0, 0, this.texture('stash-glint', v.season)).setTint(v.tint)
    this.glint
      .setVisible(true)
      .setOrigin(0.5, (g.ground + 1) / g.size[1])
      .setPosition(x, y)
      .setScale(scale)
      .setDepth(STASH_DEPTH + 0.5)
  }

  private drop(key: string): void {
    const p = this.placed.get(key)
    if (!p) return
    p.img.destroy()
    p.glow?.destroy()
    p.zz?.destroy()
    this.placed.delete(key)
  }
}

/** Centre of the lamp pixels (LIGHT_ROLES) in picture pixels; the picture centre without any. */
function lightCentre(def: ArtifactSprite): [number, number] {
  let sx = 0
  let sy = 0
  let n = 0
  def.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++)
      if (LIGHT_ROLES.includes(row[x])) {
        sx += x + 0.5
        sy += y + 0.5
        n++
      }
  })
  return n === 0 ? [def.size[0] / 2, def.size[1] / 2] : [sx / n, sy / n]
}

/** An acorn or glint icon over each resident in `carry` (the return show, spec 8.3). */
export class CarryIcons {
  private readonly imgs = new Map<string, Phaser.GameObjects.Image>()
  private tint = NO_TINT

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly icons: Record<string, IconDef>,
  ) {}

  sync(
    residents: readonly Resident[],
    spriteOf: (i: number) => Phaser.GameObjects.Sprite,
    tint: number,
  ): void {
    if (tint !== this.tint) {
      this.tint = tint
      for (const img of this.imgs.values()) img.setTint(tint)
    }
    residents.forEach((r, i) => {
      const load = r.state === 'carry' && !r.hidden ? r.errand?.load : undefined
      const img = this.imgs.get(r.id)
      if (!load) {
        img?.setVisible(false)
        return
      }
      const tex = bufferTexture(this.scene, `icon:${load}`, () => composeIcon(this.icons[load]))
      const sp = spriteOf(i)
      const icon = img ?? this.scene.add.image(0, 0, tex).setOrigin(0.5, 1).setTint(this.tint)
      this.imgs.set(r.id, icon)
      icon
        .setTexture(tex)
        .setScale((LOAD_SCALE * Math.abs(sp.scaleY)) / r.scale)
        .setPosition(sp.x, sp.y - sp.displayHeight)
        .setDepth(sp.depth + 0.5)
        .setVisible(true)
    })
  }

  destroy(): void {
    for (const img of this.imgs.values()) img.destroy()
    this.imgs.clear()
  }
}
