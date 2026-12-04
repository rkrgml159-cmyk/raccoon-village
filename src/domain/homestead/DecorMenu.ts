import { ARTIFACT_KINDS, costOf, inviteCost } from '../economy/Rules'
import type { ArtifactKind, EconomyRules } from '../economy/Rules'
import type { Resource } from '../economy/Inventory'
import { unlock, wear, type SkinDef } from '../skins/Skins'
import { census, invite, type JoinInput } from '../village/Joining'
import type { SimEnv, VillageState } from '../village/Simulation'
import { artifactAt, build, move, remove, upgrade, type Homestead } from './Homestead'
import type { SlotRef } from './Slots'
import { isPortrait } from '../village/Lanes'
import { markSeen } from '../story/Story'

export type DecorState =
  | { mode: 'off' }
  | { mode: 'on' }
  | { mode: 'build'; at: SlotRef }
  | { mode: 'artifact'; at: SlotRef }
  | { mode: 'move'; at: SlotRef }
  | { mode: 'resident'; id: string }
  | { mode: 'book'; pick?: string }

export type DecorTap =
  | { t: 'button' }
  | { t: 'slot'; at: SlotRef }
  | { t: 'artifact'; at: SlotRef }
  | { t: 'resident'; id: string }
  | { t: 'item'; key: string }
  | { t: 'outside' }
  | { t: 'esc' }
  | { t: 'book' }
  | { t: 'relic'; id: string }
  | { t: 'panel' }

export type HomeAction =
  | { a: 'build'; kind: ArtifactKind; at: SlotRef }
  | { a: 'move'; from: SlotRef; to: SlotRef }
  | { a: 'remove'; at: SlotRef }
  | { a: 'upgrade'; at: SlotRef }
  | { a: 'invite' }
  | { a: 'skin'; id: string; skin: string }
  | { a: 'read' }

export interface MenuItem {
  key: string
  cost?: number
  resource?: Resource
  enabled: boolean
  on?: boolean
}

export interface ActionCtx {
  rules: EconomyRules
  join: JoinInput
  env: SimEnv
  skins: Record<string, SkinDef>
}

const refused = (r: unknown): boolean => typeof r === 'string'

function buildItems(v: VillageState, at: SlotRef, rules: EconomyRules): MenuItem[] {
  return ARTIFACT_KINDS.map((kind) => {
    const built = v.home.artifacts.filter((a) => a.kind === kind).length
    return {
      key: kind,
      cost: costOf(rules, kind, built),
      resource: 'acorn',
      enabled: !refused(build(v.home, kind, at, rules)),
    }
  })
}

function artifactItems(v: VillageState, at: SlotRef, ctx: ActionCtx): MenuItem[] {
  const { rules } = ctx
  const art = artifactAt(v.home, at)
  if (!art) return []
  const items: MenuItem[] = [
    { key: 'move', enabled: true },
    {
      key: 'remove',
      enabled: !refused(remove(v.home, at, rules, census(v.residents, ctx.join.species))),
    },
  ]
  if (art.kind !== 'den') return items
  const stage = art.stage ?? 1
  if (stage < rules.artifacts.den.stages) {
    items.push({
      key: 'upgrade',
      cost: rules.artifacts.den.upgrade?.[stage - 1],
      resource: 'acorn',
      enabled: !refused(upgrade(v.home, at, rules)),
    })
  }
  items.push({
    key: 'invite',
    cost: inviteCost(rules, v.home.joins),
    resource: 'heart',
    enabled: !refused(invite(v, ctx.join, ctx.env, rules)),
  })
  return items
}

function residentItems(v: VillageState, id: string, ctx: ActionCtx): MenuItem[] {
  if (!v.residents.some((r) => r.id === id)) return []
  const { home } = v
  return Object.entries(ctx.rules.skins).map(([skin, price]) => {
    if (!home.unlockedSkins.includes(skin)) {
      return { key: skin, cost: price, resource: 'glint', enabled: home.inventory.glint >= price }
    }
    const slot = ctx.skins[skin]?.slot
    return { key: skin, enabled: true, on: !!slot && home.skins[id]?.[slot] === skin }
  })
}

/** The row for `s`; empty when there is none or what it points at is gone. */
export function menuItems(s: DecorState, v: VillageState, ctx: ActionCtx): MenuItem[] {
  switch (s.mode) {
    case 'build':
      return buildItems(v, s.at, ctx.rules)
    case 'artifact':
      return artifactItems(v, s.at, ctx)
    case 'resident':
      return residentItems(v, s.id, ctx)
    default:
      return []
  }
}

const ON: DecorState = { mode: 'on' }

/** What a tap on the world does from the resting `on` mode. */
function open(tap: DecorTap): DecorState {
  if (tap.t === 'slot') return { mode: 'build', at: tap.at }
  if (tap.t === 'artifact') return { mode: 'artifact', at: tap.at }
  if (tap.t === 'resident') return { mode: 'resident', id: tap.id }
  return ON
}

function pick(s: DecorState, key: string): { state: DecorState; action?: HomeAction } | null {
  switch (s.mode) {
    case 'build':
      return { state: ON, action: { a: 'build', kind: key as ArtifactKind, at: s.at } }
    case 'resident':
      return { state: ON, action: { a: 'skin', id: s.id, skin: key } }
    case 'artifact':
      if (key === 'move') return { state: { mode: 'move', at: s.at } }
      if (key === 'remove' || key === 'upgrade') {
        return { state: ON, action: { a: key, at: s.at } }
      }
      return key === 'invite' ? { state: ON, action: { a: 'invite' } } : null
    default:
      return null
  }
}

/** Pure tap handler. `items` is the row `menuItems` gave for `s`. */
export function decorReduce(
  s: DecorState,
  tap: DecorTap,
  items: MenuItem[],
): { state: DecorState; action?: HomeAction } {
  if (s.mode === 'off') return { state: tap.t === 'button' ? ON : s }
  if (tap.t === 'button') return { state: { mode: 'off' } }
  if (s.mode === 'book') {
    if (tap.t === 'book' || tap.t === 'esc' || tap.t === 'outside') return { state: ON }
    // The open book covers the world: only a found relic's cell does anything.
    return { state: tap.t === 'relic' ? { mode: 'book', pick: tap.id } : s }
  }
  if (tap.t === 'book') return { state: { mode: 'book' }, action: { a: 'read' } }
  if (s.mode === 'on') {
    if (tap.t === 'esc' || tap.t === 'outside') return { state: { mode: 'off' } }
    return { state: tap.t === 'item' ? s : open(tap) }
  }
  if (tap.t === 'esc' || tap.t === 'outside') return { state: ON }
  // The row points at something that is gone: any tap drops back to `on`.
  if ((s.mode === 'artifact' || s.mode === 'resident') && items.length === 0) return { state: ON }
  if (s.mode === 'move') {
    return tap.t === 'slot'
      ? { state: ON, action: { a: 'move', from: s.at, to: tap.at } }
      : { state: open(tap) }
  }
  if (tap.t === 'item') {
    const item = items.find((i) => i.key === tap.key)
    return (item?.enabled && pick(s, tap.key)) || { state: s }
  }
  return { state: open(tap) }
}

const apply = (v: VillageState, home: Homestead | string): VillageState =>
  typeof home === 'string' ? v : { ...v, home }

/** Runs `action` with the domain functions; any refusal returns `v` itself. */
export function applyAction(v: VillageState, action: HomeAction, ctx: ActionCtx): VillageState {
  const { rules } = ctx
  const { home } = v
  switch (action.a) {
    case 'build':
      return apply(v, build(home, action.kind, action.at, rules))
    case 'move':
      return apply(v, move(home, action.from, action.to))
    case 'remove':
      return apply(v, remove(home, action.at, rules, census(v.residents, ctx.join.species)))
    case 'upgrade':
      return apply(v, upgrade(home, action.at, rules))
    case 'invite': {
      const r = invite(v, ctx.join, ctx.env, rules)
      return typeof r === 'string' ? v : r.state
    }
    case 'skin': {
      if (!v.residents.some((r) => r.id === action.id)) return v
      const unlocked = unlock(home, action.skin, rules)
      if (typeof unlocked === 'string') return v
      return apply(v, wear(unlocked, action.id, action.skin, ctx.skins))
    }
    case 'read':
      return markSeen(v)
  }
}

// --- Screen layout (pure; screen pixels, origin top-left) ---

/** Smallest tappable side, in screen pixels (spec 7.2). */
export const MIN_TOUCH = 44
const EDGE = 12
const GAP = 8
const BUTTON = 48
/** A row item: picture on top, price digits under it. */
export const ITEM_W = 56
export const ITEM_H = 64
/** Counters: icon and digits drawn at this many screen pixels per art pixel. */
export const COUNTER_PX = 3
/** Room for this many digits per counter (hearts pass 10,000 in the second week). */
export const COUNTER_DIGITS = 5
const ICON_ART = 12
const DIGIT_ART: [number, number] = [3, 5]
const COUNTER_GAP = 12

export interface Box {
  key: string
  x: number
  y: number
  w: number
  h: number
}

type View = { width: number; height: number }

/** Portrait: the button's top edge, under the counters (the front lane is at the bottom). */
const PORTRAIT_TOP = 60

/**
 * The leaf button, 12 px from the right edge: bottom-right on a wide screen, top-right under the
 * counters on a portrait phone (the bottom of a phone is the front lane).
 */
export function buttonBox(view: View): Box {
  return {
    key: 'button',
    x: view.width - EDGE - BUTTON,
    y: isPortrait(view) ? PORTRAIT_TOP : view.height - EDGE - BUTTON,
    w: BUTTON,
    h: BUTTON,
  }
}

/**
 * The menu row left of the button: along the bottom on a wide screen (lines added from the bottom
 * up), from the button's top downwards on a portrait phone. Lines are added when one line would
 * not fit, and balanced so 6 items on a phone are 3 + 3.
 */
export function layoutRow(keys: string[], view: View, button: Box): Box[] {
  if (keys.length === 0) return []
  const left = EDGE
  const right = button.x - EDGE
  const fit = Math.max(1, Math.floor((right - left + GAP) / (ITEM_W + GAP)))
  const lines = Math.ceil(keys.length / fit)
  const per = Math.ceil(keys.length / lines)
  const portrait = isPortrait(view)
  return keys.map((key, n) => {
    const line = Math.floor(n / per)
    const count = Math.min(per, keys.length - line * per)
    const width = count * ITEM_W + (count - 1) * GAP
    const x0 = left + Math.max(0, (right - left - width) / 2)
    const fromBottom = lines - 1 - line
    const y = portrait
      ? button.y + line * (ITEM_H + GAP)
      : view.height - EDGE - ITEM_H - fromBottom * (ITEM_H + GAP)
    return {
      key,
      x: Math.round(x0 + (n - line * per) * (ITEM_W + GAP)),
      y,
      w: ITEM_W,
      h: ITEM_H,
    }
  })
}

/** Width of `n` digits drawn at `px` screen pixels per art pixel (one art pixel between). */
export function digitsWidth(n: number, px: number): number {
  return n <= 0 ? 0 : (n * DIGIT_ART[0] + (n - 1)) * px
}

/** The three resource counters across the top-right, each wide enough for 5 digits. */
export function counterBoxes(view: View): Box[] {
  const icon = ICON_ART * COUNTER_PX
  const w = icon + 2 * COUNTER_PX + digitsWidth(COUNTER_DIGITS, COUNTER_PX)
  const res: Resource[] = ['acorn', 'glint', 'heart']
  return res.map((key, n) => ({
    key,
    x: view.width - EDGE - (res.length - n) * w - (res.length - 1 - n) * COUNTER_GAP,
    y: EDGE,
    w,
    h: icon,
  }))
}

/** Tap box of a slot whose ground point is (x, y); a building's picture `bounds` is included. */
export function slotBox(
  key: string,
  x: number,
  y: number,
  bounds?: { x: number; y: number; w: number; h: number },
): Box {
  const half = BUTTON / 2
  let x0 = x - half
  let y0 = y - BUTTON + EDGE / 2
  let x1 = x + half
  let y1 = y + EDGE / 2
  if (bounds) {
    x0 = Math.min(x0, bounds.x)
    y0 = Math.min(y0, bounds.y)
    x1 = Math.max(x1, bounds.x + bounds.w)
    y1 = Math.max(y1, bounds.y + bounds.h)
  }
  return { key, x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/**
 * `b` kept clear of `control` (judged first, so it would take that part of the taps): when they
 * overlap, `b` ends at the control's top and reaches up to stay at least MIN_TOUCH tall.
 */
export function clearOf(b: Box, control: Box): Box {
  const apart =
    b.x >= control.x + control.w ||
    control.x >= b.x + b.w ||
    b.y >= control.y + control.h ||
    control.y >= b.y + b.h
  if (apart) return b
  const y1 = Math.min(b.y + b.h, control.y)
  const y0 = Math.min(b.y, y1 - MIN_TOUCH)
  return { ...b, y: y0, h: y1 - y0 }
}

/** First box under (x, y): callers list them front to back. */
export function hitAt(boxes: readonly Box[], x: number, y: number): Box | undefined {
  return boxes.find((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)
}

/**
 * The tap a hit key stands for (`button`, `item:<key>`, `slot:<lane>:<i>`, `artifact:<lane>:<i>`,
 * and in the book `book`, `relic:<id>`, `empty:<id>`, `panel`).
 */
export function tapOf(key: string): DecorTap {
  if (key === 'button') return { t: 'button' }
  if (key === 'book') return { t: 'book' }
  if (key === 'panel' || key.startsWith('empty:')) return { t: 'panel' }
  if (key.startsWith('relic:')) return { t: 'relic', id: key.slice(6) }
  if (key.startsWith('item:')) return { t: 'item', key: key.slice(5) }
  const m = /^(slot|artifact):([0-2]):(\d+)$/.exec(key)
  if (!m) return { t: 'outside' }
  const at: SlotRef = { lane: Number(m[2]) as 0 | 1 | 2, i: Number(m[3]) }
  return m[1] === 'slot' ? { t: 'slot', at } : { t: 'artifact', at }
}
