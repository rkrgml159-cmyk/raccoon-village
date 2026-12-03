import { ARTIFACT_KINDS, costOf, inviteCost } from '../economy/Rules'
import type { ArtifactKind, EconomyRules } from '../economy/Rules'
import type { Resource } from '../economy/Inventory'
import { unlock, wear, type SkinDef } from '../skins/Skins'
import { census, invite, type JoinInput } from '../village/Joining'
import type { SimEnv, VillageState } from '../village/Simulation'
import { artifactAt, build, move, remove, upgrade, type Homestead } from './Homestead'
import type { SlotRef } from './Slots'

export type DecorState =
  | { mode: 'off' }
  | { mode: 'on' }
  | { mode: 'build'; at: SlotRef }
  | { mode: 'artifact'; at: SlotRef }
  | { mode: 'move'; at: SlotRef }
  | { mode: 'resident'; id: string }

export type DecorTap =
  | { t: 'button' }
  | { t: 'slot'; at: SlotRef }
  | { t: 'artifact'; at: SlotRef }
  | { t: 'resident'; id: string }
  | { t: 'item'; key: string }
  | { t: 'outside' }
  | { t: 'esc' }

export type HomeAction =
  | { a: 'build'; kind: ArtifactKind; at: SlotRef }
  | { a: 'move'; from: SlotRef; to: SlotRef }
  | { a: 'remove'; at: SlotRef }
  | { a: 'upgrade'; at: SlotRef }
  | { a: 'invite' }
  | { a: 'skin'; id: string; skin: string }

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
  }
}
