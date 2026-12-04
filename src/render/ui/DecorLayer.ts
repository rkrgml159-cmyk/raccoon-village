import Phaser from 'phaser'
import type { Inventory } from '@domain/economy/Inventory'
import {
  COUNTER_DIGITS,
  COUNTER_PX,
  buttonBox,
  clearOf,
  counterBoxes,
  digitsWidth,
  hitAt,
  layoutRow,
  slotBox,
  tapOf,
  type Box,
  type DecorState,
  type DecorTap,
  type MenuItem,
} from '@domain/homestead/DecorMenu'
import { artifactAt, type Homestead } from '@domain/homestead/Homestead'
import { bookBox, bookHits, type BookLayout } from '@domain/story/BookLayout'
import type { RelicText } from '@domain/story/RelicData'
import { SLOT_COLS, SLOT_LANES, sameSlot, slotX, type SlotRef } from '@domain/homestead/Slots'
import type { SkinDef } from '@domain/skins/Skins'
import { composeIcon, type IconDef } from '@domain/sprites/Icon'
import { LANES } from '@domain/village/Lanes'
import { bufferTexture } from '../homestead/HomesteadLayer'
import { RelicBook } from './RelicBook'

/** Above the bubbles (2,000,000): the controls must stay readable. */
const DEPTH = 3_000_000
const FADE_MS = 250
const OFF_ALPHA = 0.35
const SLOT_ALPHA = 0.5
const SLOT_PX = 3
const BUTTON_PX = 4
/** Item picture area (square) and price digits under it. */
const PIC = 48
const PIC_TOP = 3
const PRICE_PX = 2
const PANEL = 0x1e1a17
const PANEL_ALPHA = 0.6
const WORN = 0xf4efe4
const RADIUS = 6
const MAX_COUNT = 10 ** COUNTER_DIGITS - 1
/** The dot on the book button while a relic is still unseen. */
const DOT = 0xe0505a
const DOT_R = 5

type Rect = { x: number; y: number; w: number; h: number }
const bottom = (b: Rect): number => b.y + b.h

export interface DecorSlot {
  at: SlotRef
  /** Ground point of the slot, screen pixels. */
  x: number
  y: number
  empty: boolean
  /** Screen rectangle of the building on it, if any. */
  bounds?: Rect
}

export interface DecorView {
  state: DecorState
  items: MenuItem[]
  inventory: Inventory
  slots: DecorSlot[]
  enabled: boolean
  /** Texture key of the picture shown for a menu item. */
  iconKeyOf: (itemKey: string) => string
  /** The codex, in a village with a story: its button, and its contents while it is open. */
  book?: {
    unseen: boolean
    open?: { layout: BookLayout; chapter: string; text?: RelicText; found: ReadonlySet<string> }
  }
}

/** World point to screen pixels through the main camera. */
function camToScreen(cam: Phaser.Cameras.Scene2D.Camera, x: number, y: number): [number, number] {
  return [
    (x - cam.scrollX - cam.width / 2) * cam.zoom + cam.width / 2,
    (y - cam.scrollY - cam.height / 2) * cam.zoom + cam.height / 2,
  ]
}

/** The 15 slots as the decor screen sees them (screen ground point, empty, building bounds). */
export function decorSlots(
  scene: Phaser.Scene,
  home: Homestead,
  visible: readonly [number, number],
  boundsOf: (at: SlotRef) => Rect | undefined,
): DecorSlot[] {
  const { width, height } = scene.scale
  const out: DecorSlot[] = []
  for (let lane = 0; lane < SLOT_LANES; lane++)
    for (let i = 0; i < SLOT_COLS; i++) {
      const at: SlotRef = { lane: lane as 0 | 1 | 2, i }
      const [x, y] = camToScreen(
        scene.cameras.main,
        slotX(i, visible) * width,
        LANES[lane].y * height,
      )
      const bounds = boundsOf(at)
      // A building's tap box follows its picture, which may sit off its slot (portrait clamp).
      const bx = bounds ? bounds.x + bounds.w / 2 : x
      out.push({ at, x: bx, y, empty: !artifactAt(home, at), bounds })
    }
  return out
}

/**
 * Texture of a menu item's picture: a building kind's own picture (`art`), a skin's own pixels,
 * else the UI icon of that name.
 */
export function decorIconKey(
  scene: Phaser.Scene,
  key: string,
  src: {
    art: (key: string) => string | undefined
    skins: Record<string, SkinDef>
    icons: Record<string, IconDef>
  },
): string {
  const art = src.art(key)
  if (art) return art
  const skin = src.skins[key]
  if (skin) {
    const size: [number, number] = [skin.rows[0].length, skin.rows.length]
    return bufferTexture(scene, `skin-icon:${key}`, () =>
      composeIcon({ id: key, size, rows: skin.rows, colors: skin.colors }),
    )
  }
  return bufferTexture(scene, `icon:${key}`, () => composeIcon(src.icons[key]))
}

/**
 * The decor screen in screen pixels: the leaf button, and in decor mode the empty-slot marks,
 * the resource counters and the menu row. One container follows the camera so its children are
 * placed in screen pixels whatever the zoom. Taps come back through `onTap`.
 */
export class DecorLayer {
  private readonly root: Phaser.GameObjects.Container
  private readonly marks: Phaser.GameObjects.Image[] = []
  private readonly button: Phaser.GameObjects.Image
  private readonly bookButton: Phaser.GameObjects.Image
  private readonly dot: Phaser.GameObjects.Arc
  private readonly relicBook: RelicBook
  private counters?: Phaser.GameObjects.Container
  private row?: Phaser.GameObjects.Container
  private counterSig = ''
  private rowSig = ''
  private rowState = ''
  private boxes: Box[] = []
  /**
   * `boxes[0, controls)` are the button, the book button, the row and the empty-slot marks; then
   * buildings. While the codex is open every box is a control (`bookHits`).
   */
  private controls = 0
  private enabled = false
  /** The codex is open: it takes every tap. */
  private reading = false

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly icons: Record<string, IconDef>,
    private readonly onTap: (tap: DecorTap) => void,
  ) {
    this.root = scene.add.container(0, 0).setDepth(DEPTH).setVisible(false)
    this.button = scene.add.image(0, 0, this.icon('button-leaf')).setOrigin(0, 0)
    this.button.setScale(BUTTON_PX)
    this.relicBook = new RelicBook(scene, icons)
    this.bookButton = scene.add.image(0, 0, this.icon('book')).setOrigin(0, 0).setScale(BUTTON_PX)
    this.dot = scene.add.circle(0, 0, DOT_R, DOT)
    // The book's panel under both buttons (a small phone may put the panel under them).
    this.root.add([this.relicBook.root, this.bookButton, this.dot, this.button])
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.onUp, this)
    scene.input.keyboard?.on('keydown-ESC', this.onEsc, this)
  }

  /**
   * True when (x, y) is on the button, the book button, the menu row or a slot mark (they hide
   * residents), and anywhere while the codex is open.
   */
  controlAt(x: number, y: number): boolean {
    if (!this.enabled) return false
    return this.reading || hitAt(this.boxes.slice(0, this.controls), x, y) !== undefined
  }

  sync(v: DecorView): Box[] {
    const cam = this.scene.cameras.main
    // Screen (0, 0) in world space; children are then laid out in screen pixels.
    const ox = (0 - cam.width / 2) / cam.zoom + cam.width / 2 + cam.scrollX
    const oy = (0 - cam.height / 2) / cam.zoom + cam.height / 2 + cam.scrollY
    this.root.setPosition(ox, oy).setScale(1 / cam.zoom)
    this.enabled = v.enabled
    this.root.setVisible(v.enabled)
    if (!v.enabled) {
      this.boxes = []
      this.controls = 0
      this.reading = false
      return []
    }
    const view = { width: this.scene.scale.width, height: this.scene.scale.height }
    const on = v.state.mode !== 'off'
    const button = buttonBox(view)
    this.button.setPosition(button.x, button.y)
    const book = on && v.book ? bookBox(view) : undefined
    this.bookButton.setVisible(book !== undefined)
    this.dot.setVisible(book !== undefined && v.book!.unseen)
    if (book) {
      this.bookButton.setPosition(book.x, book.y)
      this.dot.setPosition(book.x + book.w, book.y)
    }
    const open = v.state.mode === 'book' ? v.book?.open : undefined
    this.reading = open !== undefined
    const pick = v.state.mode === 'book' ? v.state.pick : undefined
    this.relicBook.sync(open && { ...open, pick })
    // The open codex hides the slot marks and the counters (it has no row) and takes every tap.
    this.syncMarks(v, on && !open, button, book)
    this.syncCounters(v.inventory, view, on && !open)
    const row = layoutRow(
      v.items.map((i) => i.key),
      view,
      button,
    ).map((b) => ({ ...b, key: `item:${b.key}` }))
    this.syncRow(v, row)
    if (open) {
      const ids = open.layout.cells.map((c) => c.key.slice(c.key.indexOf(':') + 1))
      this.boxes = bookHits(view, ids, open.found)
      this.controls = this.boxes.length
      return this.boxes
    }
    const world = on ? this.worldBoxes(v.slots, button, book) : []
    // The marks are drawn over the residents: a tap on one is the slot's, whoever stands there.
    const marks = world.filter((b) => b.key.startsWith('slot:'))
    const buildings = world.filter((b) => !b.key.startsWith('slot:'))
    const lead = book ? [button, book] : [button]
    this.boxes = [...lead, ...row, ...marks, ...buildings]
    this.controls = lead.length + row.length + marks.length
    return this.boxes
  }

  destroy(): void {
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.onUp, this)
    this.scene.input.keyboard?.off('keydown-ESC', this.onEsc, this)
    this.relicBook.destroy()
    this.root.destroy()
  }

  private onUp(pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    if (!this.enabled) return
    const control = hitAt(this.boxes.slice(0, this.controls), pointer.x, pointer.y)
    if (control) return this.onTap(tapOf(control.key))
    // A resident took this tap (its own handler runs first), unless the codex is open.
    if (over.length > 0 && !this.reading) return
    const hit = hitAt(this.boxes.slice(this.controls), pointer.x, pointer.y)
    this.onTap(hit ? tapOf(hit.key) : { t: 'outside' })
  }

  private onEsc(): void {
    if (this.enabled) this.onTap({ t: 'esc' })
  }

  /**
   * Slots and buildings in drawing order front to back (front lane first; in a lane the right one,
   * drawn over its left neighbour), clear of the button and the book button.
   */
  private worldBoxes(slots: DecorSlot[], button: Box, book: Box | undefined): Box[] {
    return [...slots]
      .sort((a, b) => b.at.lane - a.at.lane || b.at.i - a.at.i)
      .map((s) =>
        slotBox(
          `${s.empty ? 'slot' : 'artifact'}:${s.at.lane}:${s.at.i}`,
          s.x,
          s.y,
          s.empty ? undefined : s.bounds,
        ),
      )
      .map((b) => this.clear(b, button, book))
  }

  private clear(b: Box, button: Box, book: Box | undefined): Box {
    const c = clearOf(b, button)
    return book ? clearOf(c, book) : c
  }

  private syncMarks(v: DecorView, on: boolean, button: Box, book: Box | undefined): void {
    const chosen = 'at' in v.state ? v.state.at : undefined
    v.slots.forEach((s, n) => {
      let mark = this.marks[n]
      if (!mark) {
        mark = this.scene.add.image(0, 0, this.icon('slot')).setOrigin(0.5, 1)
        this.marks.push(mark)
        this.root.addAt(mark, 0)
      }
      const lit = chosen !== undefined && sameSlot(chosen, s.at)
      mark
        .setVisible(on && s.empty)
        // A slot under a button shows its mark (and tap area) just above that button.
        .setPosition(s.x, Math.min(s.y, bottom(this.clear(slotBox('', s.x, s.y), button, book))))
        .setScale(SLOT_PX)
        .setAlpha(lit ? 1 : SLOT_ALPHA)
    })
  }

  private syncCounters(inv: Inventory, view: { width: number; height: number }, on: boolean): void {
    const sig = `${view.width}x${view.height}:${inv.acorn},${inv.glint},${inv.heart}`
    if (sig !== this.counterSig) {
      this.counterSig = sig
      this.counters?.destroy()
      const c = this.scene.add.container(0, 0)
      for (const b of counterBoxes(view)) {
        const key = b.key as keyof Inventory
        c.add(this.panel(b, 4))
        c.add(this.scene.add.image(b.x, b.y, this.icon(key)).setOrigin(0, 0).setScale(COUNTER_PX))
        const icon = this.icons[key].size[0] * COUNTER_PX
        const value = String(Math.min(MAX_COUNT, Math.max(0, Math.floor(inv[key]))))
        this.digits(c, value, b.x + icon + 2 * COUNTER_PX, b.y + b.h / 2, COUNTER_PX, 'left')
      }
      this.counters = c
      this.root.add(c)
    }
    this.counters?.setVisible(on)
  }

  private syncRow(v: DecorView, boxes: Box[]): void {
    const state = JSON.stringify(v.state)
    const keys = v.items.map((i) => v.iconKeyOf(i.key))
    const sig = JSON.stringify([state, v.items, keys, boxes])
    if (sig === this.rowSig) return
    this.rowSig = sig
    this.row?.destroy()
    this.row = undefined
    if (boxes.length === 0) {
      this.rowState = ''
      return
    }
    const c = this.scene.add.container(0, 0)
    v.items.forEach((item, n) => c.add(this.item(item, boxes[n], keys[n])))
    // Only a new row fades in; a row whose prices or states change stays put.
    if (state !== this.rowState) {
      c.setAlpha(0)
      this.scene.tweens.add({ targets: c, alpha: 1, duration: FADE_MS })
    }
    this.rowState = state
    this.row = c
    // The button stays on top.
    this.root.addAt(c, this.root.getIndex(this.button))
  }

  private item(item: MenuItem, b: Box, tex: string): Phaser.GameObjects.Container {
    const c = this.scene.add.container(0, 0)
    c.add(this.panel(b, 0))
    if (item.on) {
      c.add(
        this.scene.add
          .graphics()
          .lineStyle(2, WORN, 1)
          .strokeRoundedRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2, RADIUS),
      )
    }
    const pic = this.scene.add.image(b.x + b.w / 2, b.y + PIC_TOP + PIC / 2, tex)
    const fit = Math.min(PIC / pic.width, PIC / pic.height)
    pic.setScale(fit >= 1 ? Math.floor(fit) : fit)
    c.add(pic)
    if (item.cost !== undefined) {
      const y = b.y + PIC_TOP + PIC + (b.h - PIC_TOP - PIC) / 2
      this.digits(c, String(item.cost), b.x + b.w / 2, y, PRICE_PX, 'centre')
    }
    if (!item.enabled) c.setAlpha(OFF_ALPHA)
    return c
  }

  private panel(b: Box, pad: number): Phaser.GameObjects.Graphics {
    return this.scene.add
      .graphics()
      .fillStyle(PANEL, PANEL_ALPHA)
      .fillRoundedRect(b.x - pad, b.y - pad, b.w + 2 * pad, b.h + 2 * pad, RADIUS)
  }

  /** Digit glyphs of `text`, vertically centred on `cy`. */
  private digits(
    c: Phaser.GameObjects.Container,
    text: string,
    x: number,
    cy: number,
    px: number,
    align: 'left' | 'centre',
  ): void {
    const def = this.icons.digits
    const [gw, gh] = def.size
    let gx = align === 'left' ? x : x - digitsWidth(text.length, px) / 2
    const top = Math.round(cy - (gh * px) / 2)
    for (const ch of text) {
      const key = bufferTexture(this.scene, `icon:digits:${ch}`, () => composeIcon(def, ch))
      c.add(this.scene.add.image(Math.round(gx), top, key).setOrigin(0, 0).setScale(px))
      gx += (gw + 1) * px
    }
  }

  private icon(id: string): string {
    return bufferTexture(this.scene, `icon:${id}`, () => composeIcon(this.icons[id]))
  }
}
