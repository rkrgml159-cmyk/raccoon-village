import { initialNeeds } from '../mind/Needs'
import { regenStock, type Homestead } from '../homestead/Homestead'
import type { Mind, VillageState } from '../village/Simulation'
import { gain } from './Inventory'
import type { EconomyRules } from './Rules'

export interface Reward {
  acorn: number
  glint: number
  heart: number
}

const HOUR_MS = 3_600_000
const NONE: Reward = { acorn: 0, glint: 0, heart: 0 }
const RESOURCES = ['acorn', 'glint', 'heart'] as const

/** Real ms away (`nowMs - savedAt`): 0 below `minMs`, a clock gone back or a bad time; capped. */
export function elapsedSince(savedAt: number, nowMs: number, rules: EconomyRules): number {
  const d = nowMs - savedAt
  if (!Number.isFinite(savedAt) || !Number.isFinite(nowMs) || d < rules.offline.minMs) return 0
  return Math.min(d, rules.offline.capMs)
}

/** What the village made while away, from a formula rather than ticks. Whole and never negative. */
export function offlineReward(
  home: Homestead,
  residents: number,
  elapsedMs: number,
  rules: EconomyRules,
): Reward {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return { ...NONE }
  const h = elapsedMs / HOUR_MS
  const o = rules.offline
  const n = Math.max(0, residents)
  const count = (kind: string): number => home.artifacts.filter((a) => a.kind === kind).length
  const per = (buildings: number, perBuilding: number, perResident: number): number =>
    Math.floor(Math.min(buildings * perBuilding, n * perResident) * h)
  return {
    acorn: per(count('tree'), o.acornPerTreeHour, o.acornPerResidentHour),
    glint: per(count('well'), o.glintPerWellHour, o.glintPerResidentHour),
    heart: n >= 2 ? Math.floor(n * o.heartPerResidentHour * h) : 0,
  }
}

/**
 * Applies time away: the reward goes into the inventory, tree and well stock refills as it would
 * over `elapsedMs` of play (full after a long absence), needs are rolled anew after
 * `rerollNeedsMs` and relations drift back by `elapsedMs`. Clocks stay as they are. No time or a
 * bad time returns `state` itself. Never mutates `state`.
 */
export function applyOffline(
  state: VillageState,
  elapsedMs: number,
  rules: EconomyRules,
  rng: () => number,
): { state: VillageState; reward: Reward } {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return { state, reward: { ...NONE } }
  const reward = offlineReward(state.home, state.residents.length, elapsedMs, rules)
  let inventory = state.home.inventory
  for (const r of RESOURCES) inventory = gain(inventory, r, reward[r])
  // Time away counts toward each pair's heart cooldown: the last heart was that much longer ago.
  const heartAt = Object.fromEntries(
    Object.entries(state.home.heartAt).map(([key, at]) => [key, at - elapsedMs]),
  )
  const home: Homestead = { ...regenStock(state.home, elapsedMs, rules), inventory, heartAt }
  const reroll = elapsedMs >= rules.offline.rerollNeedsMs
  const minds: Record<string, Mind> = {}
  for (const [id, m] of Object.entries(state.minds)) {
    const needs = reroll ? initialNeeds(rng) : { ...m.needs }
    minds[id] = { needs, traits: m.traits, iconShown: new Set(m.iconShown) }
  }
  const relations = state.relations.clone()
  relations.decay(elapsedMs)
  return { state: { ...state, home, minds, relations }, reward }
}
