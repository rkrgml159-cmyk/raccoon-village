import type { Needs } from '../mind/Needs'
import type { Inventory } from './Inventory'

export type ArtifactKind = 'den' | 'tree' | 'well' | 'bench' | 'lantern' | 'tunnel'
export const ARTIFACT_KINDS: readonly ArtifactKind[] = [
  'den',
  'tree',
  'well',
  'bench',
  'lantern',
  'tunnel',
]

export interface ArtifactRule {
  max: number
  stages: number
  sprites: string[]
  glow?: string
  cost: number[]
  upgrade?: number[]
  stock?: { gives: 'acorn' | 'glint'; everyMs: number; max: number }
}

export interface EconomyRules {
  start: Inventory
  artifacts: Record<ArtifactKind, ArtifactRule>
  skins: Record<string, number>
  invite: { base: number; perJoin: number }
  capacityMax: number
  forageAcornChance: number
  /** Chance (0..1) of finding a relic: when building up, peeking into a well, foraging. */
  relics: { onBuild: number; onPeek: number; onForage: number }
  /** Chance (0..1) that a speech bubble of a translator village carries a subtitle. */
  subtitles: { chance: number }
  weights: { gather: number; peek: number }
  relief: { gather: Partial<Needs>; peek: Partial<Needs> }
  actMs: [number, number]
  errandMs: number
  heart: { pairEveryMs: number; petEveryMs: number }
  benchSit: number
  offline: {
    capMs: number
    minMs: number
    rerollNeedsMs: number
    acornPerTreeHour: number
    acornPerResidentHour: number
    glintPerWellHour: number
    glintPerResidentHour: number
    heartPerResidentHour: number
  }
  stashLevels: [number, number]
  carry: { max: number; ms: number }
}

const bad = (msg: string): never => {
  throw new Error(`economy: ${msg}`)
}

/** Every number anywhere under `v` must be finite and >= 0. */
function checkNumbers(v: unknown, path: string): void {
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || v < 0) bad(`${path} must be a finite number >= 0`)
  } else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) checkNumbers(x, `${path}.${k}`)
  }
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Merges `economy.json` and `artifacts.json` per kind and checks the result. */
export function validateRules(economy: unknown, artifacts: unknown): EconomyRules {
  if (!isObj(economy) || !isObj(artifacts)) return bad('files must be objects')
  const { artifacts: perKind, ...rest } = economy
  checkNumbers(rest, 'rules')
  if (!isObj(rest.relics)) return bad('relics must be an object')
  for (const k of ['onBuild', 'onPeek', 'onForage']) {
    const v = rest.relics[k]
    if (typeof v !== 'number' || !(v >= 0 && v <= 1)) bad(`relics.${k} must be in 0..1`)
  }
  if (!isObj(rest.subtitles)) return bad('subtitles must be an object')
  const sc = rest.subtitles.chance
  if (typeof sc !== 'number' || !(sc >= 0 && sc <= 1)) bad('subtitles.chance must be in 0..1')
  if (!isObj(perKind)) return bad('artifacts must be an object')
  const merged: Record<string, unknown> = {}
  for (const kind of ARTIFACT_KINDS) {
    const eco = perKind[kind]
    const art = artifacts[kind]
    if (!isObj(eco) || !isObj(art)) return bad(`missing artifact ${kind}`)
    checkNumbers(eco, kind)
    checkNumbers(art, kind)
    const { cost, stock } = eco
    if (!Array.isArray(cost) || cost.length === 0) bad(`${kind}.cost must be a non-empty array`)
    const { max, stages, sprites } = art
    if (typeof max !== 'number' || max < 1) bad(`${kind}.max must be >= 1`)
    if (typeof stages !== 'number' || !Array.isArray(sprites) || sprites.length !== stages)
      bad(`${kind}.sprites must have one entry per stage`)
    if (isObj(stock) && !((stock.everyMs as number) > 0)) bad(`${kind}.stock.everyMs must be > 0`)
    merged[kind] = { ...art, ...eco }
  }
  return { ...rest, artifacts: merged } as unknown as EconomyRules
}

/** Price of the next copy when `built` already stand; the last price repeats. */
export function costOf(rules: EconomyRules, kind: ArtifactKind, built: number): number {
  const { cost } = rules.artifacts[kind]
  return cost[Math.min(built, cost.length - 1)]
}

export function inviteCost(rules: EconomyRules, joins: number): number {
  return rules.invite.base + rules.invite.perJoin * joins
}
