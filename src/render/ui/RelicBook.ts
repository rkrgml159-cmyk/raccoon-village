import Phaser from 'phaser'
import type { Box } from '@domain/homestead/DecorMenu'
import type { BookLayout } from '@domain/story/BookLayout'
import type { RelicText } from '@domain/story/RelicData'
import { composeIcon, type IconDef } from '@domain/sprites/Icon'
import { bufferTexture } from '../homestead/HomesteadLayer'
import { FONT } from './BubbleLayer'

const DIM = 0x000000
const DIM_ALPHA = 0.5
const PANEL = 0x1e1a17
const PANEL_ALPHA = 1
const LIGHT = 0xf4efe4
/** Behind a found relic, so its dark outline (the panel's own colour) shows. A fur tone. */
const FOUND = 0xe6dccb
const TEXT_COLOR = '#f4efe6'
const EMPTY_ALPHA = 0.3
const RADIUS = 6

export interface RelicBookView {
  layout: BookLayout
  chapter: string
  /** Name, belief and trace of the picked relic. */
  text?: RelicText
  found: ReadonlySet<string>
  pick?: string
}

/**
 * The open codex (spec 8) in screen pixels: the screen dimmed, a panel with the chapter name, the
 * 17 relic cells (found ones show their icon) and the picked relic's three lines. No numbers.
 * `root` is placed by its owner (the decor layer, which follows the camera).
 */
export class RelicBook {
  readonly root: Phaser.GameObjects.Container
  private sig = ''

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly icons: Record<string, IconDef>,
  ) {
    this.root = scene.add.container(0, 0).setVisible(false)
  }

  sync(v: RelicBookView | undefined): void {
    this.root.setVisible(v !== undefined)
    const { width, height } = this.scene.scale
    const sig = v
      ? JSON.stringify([width, height, v.layout, v.chapter, v.text, [...v.found], v.pick])
      : ''
    if (sig === this.sig) return
    this.sig = sig
    this.root.removeAll(true)
    if (!v) return
    const { layout } = v
    const g = this.scene.add.graphics()
    g.fillStyle(DIM, DIM_ALPHA).fillRect(0, 0, width, height)
    const p = layout.panel
    g.fillStyle(PANEL, PANEL_ALPHA).fillRoundedRect(p.x, p.y, p.w, p.h, RADIUS)
    this.root.add(g)
    this.root.add(this.text(v.chapter, layout.title, layout.fontPx))
    for (const cell of layout.cells) this.cell(g, cell, v.pick)
    if (v.text) {
      const lines = [v.text.name, v.text.belief, v.text.trace]
      const lineH = layout.detail.h / lines.length
      lines.forEach((line, n) => {
        const b = { ...layout.detail, y: layout.detail.y + n * lineH, h: lineH }
        this.root.add(this.text(line, b, layout.fontPx))
      })
    }
  }

  destroy(): void {
    this.root.destroy()
  }

  private cell(g: Phaser.GameObjects.Graphics, b: Box, pick: string | undefined): void {
    const id = b.key.slice(b.key.indexOf(':') + 1)
    if (b.key.startsWith('empty:')) {
      g.fillStyle(LIGHT, EMPTY_ALPHA).fillRoundedRect(b.x, b.y, b.w, b.h, RADIUS)
      return
    }
    g.fillStyle(FOUND, 1).fillRoundedRect(b.x, b.y, b.w, b.h, RADIUS)
    const def = this.icons[`relic-${id}`]
    const key = bufferTexture(this.scene, `icon:${def.id}`, () => composeIcon(def))
    const scale = Math.max(1, Math.floor(Math.min(b.w / def.size[0], b.h / def.size[1])))
    this.root.add(this.scene.add.image(b.x + b.w / 2, b.y + b.h / 2, key).setScale(scale))
    // The pick ring sits just outside the light backing, on the dark panel (the gap is 8 px).
    if (id === pick) {
      g.lineStyle(2, LIGHT, 1).strokeRoundedRect(b.x - 3, b.y - 3, b.w + 6, b.h + 6, RADIUS)
    }
  }

  /** One line of text, vertically centred in `b`, from its left edge. */
  private text(line: string, b: Box, px: number): Phaser.GameObjects.Text {
    return this.scene.add
      .text(b.x, b.y + b.h / 2, line, { fontFamily: FONT, fontSize: `${px}px`, color: TEXT_COLOR })
      .setOrigin(0, 0.5)
  }
}
