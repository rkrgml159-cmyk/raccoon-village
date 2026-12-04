import Phaser from 'phaser'
import {
  composeLayer,
  frontBaseY,
  multiplyBuffer,
  planLayer,
  tintFor,
} from '@domain/background/ForestPlan'
import type { SkyColors } from '@domain/sky/SkyPalette'
import { hexToRgb } from '@domain/sprites/Palette'
import type { FrameBuffer } from '@domain/sprites/Compose'
import type { SceneDef, SceneLayer, TileDef } from '@domain/sprites/types'
import type { Season } from '@domain/time/DateContext'
import { LANES } from '@domain/village/Lanes'
import type { View } from '../sky/SkyLayer'

const DEPTH: Record<SceneLayer['id'], number> = { back: -5, mid: -3, front: 1_000_000 }
const REFERENCE_SIZE = 360
/** Soil band never starts above this fraction of the world height (lane 2 stands at 0.82). */
const SOIL_MIN_FRACTION = 0.86
/** Rows of grass dither kept above the ground line inside the mid buffer. */
const GROUND_HEADROOM = 3
/** The baked back-layer fog is rebuilt when the horizon colour drifts by more than this. */
const HORIZON_REBAKE = 6

interface LayerBuf {
  buf: FrameBuffer
  scale: number
  /** Screen (view-relative) y of the buffer's top row. */
  top: number
}

/**
 * Draws the mossy forest as two static images: back+mid baked into one (the back layer's alpha
 * and horizon fog are baked in, rebuilt when the horizon colour drifts), and the front layer.
 * Layers are composed at native tile resolution and scaled with NEAREST. The time-of-day grey
 * is applied through the image tint.
 */
export class ForestLayer {
  private backMid: Phaser.GameObjects.Image | null = null
  private front: Phaser.GameObjects.Image | null = null
  private backMidTex: Phaser.Textures.CanvasTexture | null = null
  private keys: string[] = []
  private backSrc: LayerBuf | null = null
  private midCanvas: HTMLCanvasElement | null = null
  private backAlpha = 1
  private cropTop = 0
  private bakedHorizon: [number, number, number] | null = null
  private w = 0
  private h = 0
  private view: View = { x: 0, y: 0, width: 0, height: 0 }
  private builtSeason: Season | null = null
  private dirty = true
  private tints: number[] = [-1, -1]
  private lastHorizon = ''
  private lastBottom = ''
  private groundY = Number.POSITIVE_INFINITY

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly def: SceneDef,
    private readonly tiles: Record<string, TileDef>,
    private readonly seed: number,
  ) {}

  /** w, h: world size (lane/ground fractions apply to it); view: visible world rectangle. */
  resize(w: number, h: number, view: View): void {
    this.w = w
    this.h = h
    this.view = view
    this.dirty = true
  }

  /** World y of the first row of the composed ground band (as drawn, after row rounding). */
  get groundTop(): number {
    return this.groundY
  }

  render(season: Season, sky: SkyColors): void {
    if (this.w === 0 || this.view.width === 0) return
    const rebuild = this.dirty || season !== this.builtSeason
    if (!rebuild && sky.horizon === this.lastHorizon && sky.bottom === this.lastBottom) return
    this.lastHorizon = sky.horizon
    this.lastBottom = sky.bottom
    const horizon = hexToRgb(sky.horizon)
    if (rebuild) {
      this.build(season)
      this.builtSeason = season
      this.dirty = false
      this.bakeBackMid(horizon)
      this.tints = [-1, -1]
    } else if (this.horizonDrifted(horizon)) {
      this.bakeBackMid(horizon)
    }
    const tint = tintFor(sky)
    const imgs = [this.backMid, this.front]
    for (let i = 0; i < imgs.length; i++) {
      const img = imgs[i]
      if (!img || this.tints[i] === tint) continue
      this.tints[i] = tint
      img.setTint(tint)
    }
  }

  destroy(): void {
    this.backMid?.destroy()
    this.front?.destroy()
    for (const key of this.keys)
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key)
    this.backMid = null
    this.front = null
    this.backMidTex = null
    this.backSrc = null
    this.midCanvas = null
    this.bakedHorizon = null
    this.groundY = Number.POSITIVE_INFINITY
    this.keys = []
  }

  private horizonDrifted(h: [number, number, number]): boolean {
    const b = this.bakedHorizon
    return (
      !b ||
      Math.max(Math.abs(b[0] - h[0]), Math.abs(b[1] - h[1]), Math.abs(b[2] - h[2])) > HORIZON_REBAKE
    )
  }

  private composeOf(layer: SceneLayer, season: Season): LayerBuf {
    const { y: vy, width: vw, height: vh } = this.view
    const palette = this.def.palettes[season]
    const scale = layer.scale * (Math.min(this.w, this.h) / REFERENCE_SIZE)
    const widthPx = Math.ceil(vw / scale)
    const placements = planLayer(layer, this.tiles, this.seed, widthPx, 1)
    // Crop to the occupied rows: from the tallest placed tile down (no transparent padding).
    const used = placements.map((p) => this.tiles[p.tile])
    let above = Math.max(1, ...used.map((t) => t.ground + 1))
    const below = Math.max(0, ...used.map((t) => t.size[1] - t.ground - 1))
    // Ground line of this layer, view-relative screen px. On tall (zoomed) phones the front
    // layer hugs the visible bottom instead of 0.90 of the world height, and sits low enough
    // that its tallest tile does not rise over the front lane's ground.
    const frontOnView = layer.id === 'front' && vh < this.h
    const baseY = frontOnView
      ? frontBaseY(vh, LANES[2].y * this.h - vy, above * scale)
      : layer.y * this.h - vy
    let groundRow: number | undefined
    let soilStartRow: number | undefined
    let bottomRows = below
    if (layer.id === 'mid') {
      const groundTop = this.def.ground.y * this.h - vy
      above = Math.max(above, Math.ceil((baseY - groundTop) / scale) + GROUND_HEADROOM)
      bottomRows = Math.max(below, Math.ceil((vh - baseY) / scale))
      groundRow = above - Math.round((baseY - groundTop) / scale)
      // Soil starts below lane 2 (0.82h) so every lane stands on moss, also on tall phones.
      const soilY = Math.max(
        groundTop + ((vh - groundTop) * 2) / 3,
        SOIL_MIN_FRACTION * this.h - vy,
      )
      soilStartRow = above + Math.round((soilY - baseY) / scale)
    }
    const heightPx = above + bottomRows
    const top = Math.round(baseY - above * scale)
    if (groundRow !== undefined) this.groundY = vy + top + groundRow * scale
    const buf = composeLayer({
      placements,
      tiles: this.tiles,
      palette,
      widthPx,
      heightPx,
      layerRow: above,
      groundRow,
      soilStartRow,
      groundPalette:
        groundRow === undefined
          ? undefined
          : { G: palette.G, g: palette.g, t: palette.t, F: palette.F },
      seed: this.seed,
    })
    return { buf, scale, top }
  }

  private toCanvas(buf: FrameBuffer): HTMLCanvasElement {
    const c = document.createElement('canvas')
    c.width = buf.w
    c.height = buf.h
    c.getContext('2d')!.putImageData(
      new ImageData(buf.rgba as Uint8ClampedArray<ArrayBuffer>, buf.w, buf.h),
      0,
      0,
    )
    return c
  }

  private canvasTexture(key: string, w: number, h: number): Phaser.Textures.CanvasTexture {
    if (this.scene.textures.exists(key)) this.scene.textures.remove(key)
    const tex = this.scene.textures.createCanvas(key, w, h)
    if (!tex) throw new Error(`cannot create texture ${key}`)
    this.keys.push(key)
    return tex
  }

  private build(season: Season): void {
    this.destroy()
    const { x: vx, y: vy, width: vw, height: vh } = this.view
    const W = Math.ceil(vw)
    const byId = (id: SceneLayer['id']): SceneLayer => this.def.layers.find((l) => l.id === id)!
    const backLayer = byId('back')
    this.backAlpha = backLayer.alpha ?? 1
    this.backSrc = this.composeOf(backLayer, season)
    const mid = this.composeOf(byId('mid'), season)
    // Merged image spans the highest occupied row of back/mid down to the view bottom.
    const cropTop = Math.max(0, Math.min(this.backSrc.top, mid.top))
    const H = Math.max(1, Math.ceil(vh) - cropTop)
    this.cropTop = cropTop
    this.midCanvas = document.createElement('canvas')
    this.midCanvas.width = W
    this.midCanvas.height = H
    const mctx = this.midCanvas.getContext('2d')!
    mctx.imageSmoothingEnabled = false
    mctx.drawImage(
      this.toCanvas(mid.buf),
      0,
      mid.top - cropTop,
      mid.buf.w * mid.scale,
      mid.buf.h * mid.scale,
    )

    const tex = this.canvasTexture(`forest:backmid:${season}:${W}x${H}`, W, H)
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST)
    this.backMidTex = tex
    this.backMid = this.scene.add
      .image(vx, vy + cropTop, tex.key)
      .setOrigin(0, 0)
      .setDepth(DEPTH.mid)

    const front = this.composeOf(byId('front'), season)
    const ftex = this.canvasTexture(
      `forest:front:${season}:${front.buf.w}x${front.buf.h}`,
      front.buf.w,
      front.buf.h,
    )
    ftex
      .getContext()
      .putImageData(
        new ImageData(front.buf.rgba as Uint8ClampedArray<ArrayBuffer>, front.buf.w, front.buf.h),
        0,
        0,
      )
    ftex.refresh()
    ftex.setFilter(Phaser.Textures.FilterMode.NEAREST)
    this.front = this.scene.add
      .image(vx, vy + front.top, ftex.key)
      .setOrigin(0, 0)
      .setScale(front.scale)
      .setDepth(DEPTH.front)
  }

  /** Bakes back (alpha + horizon fog) under mid into the back+mid texture. */
  private bakeBackMid(horizon: [number, number, number]): void {
    if (!this.backSrc || !this.midCanvas || !this.backMidTex) return
    const { buf, scale, top } = this.backSrc
    const fog: FrameBuffer = { w: buf.w, h: buf.h, rgba: new Uint8ClampedArray(buf.rgba) }
    multiplyBuffer(fog, horizon)
    const ctx = this.backMidTex.getContext()
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.imageSmoothingEnabled = false
    ctx.globalAlpha = this.backAlpha
    ctx.drawImage(this.toCanvas(fog), 0, top - this.cropTop, buf.w * scale, buf.h * scale)
    ctx.globalAlpha = 1
    ctx.drawImage(this.midCanvas, 0, 0)
    this.backMidTex.refresh()
    this.bakedHorizon = horizon
  }
}
