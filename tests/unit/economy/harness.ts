import { BEHAVIOR_TRAITS, RELICS, SPECIES } from '@domain/sprites/catalog'
import { allVariants } from '@domain/sprites/SpriteRegistry'
import { resolveVariant } from '@domain/sprites/Palette'
import { profileFor } from '@domain/resident/UtilityAI'
import { mulberry32 } from '@domain/rng'
import type { Inventory } from '@domain/economy/Inventory'
import { applyOffline, type Reward } from '@domain/economy/Offline'
import { ARTIFACT_KINDS, costOf, type ArtifactKind, type EconomyRules } from '@domain/economy/Rules'
import {
  build,
  capacity,
  upgrade,
  type Artifact,
  type Homestead,
  type SkinSlot,
} from '@domain/homestead/Homestead'
import { SLOT_COLS, SLOT_LANES, slotX, type SlotRef } from '@domain/homestead/Slots'
import { fromSnapshot, parseSnapshot, toSnapshot, type SaveCatalog } from '@domain/save/Snapshot'
import { unlock, wear, type SkinDef } from '@domain/skins/Skins'
import { createHomeVillage, invite, type JoinInput } from '@domain/village/Joining'
import { pet, stepVillage, type SimEnv, type VillageState } from '@domain/village/Simulation'

export interface DayLog {
  day: number
  residents: number
  kinds: number
  skins: number
  inventory: Inventory
  complete: boolean
  /** Count per artifact kind (the first-10-minutes and day-1 goals name dens, trees and wells). */
  built: Record<ArtifactKind, number>
}

const RANGE = [0.05, 0.95] as const
const DT = 1000
const ACT_EVERY_MS = 5000
const MIN = 60_000
const GAP_MS = 28_800_000

export const JOIN: JoinInput = {
  species: SPECIES,
  variantsOf: (_id, sp) => allVariants(sp),
  bodyScaleOf: (id, v) => resolveVariant(SPECIES[id], v).bodyScale,
}

export const envFor = (rules: EconomyRules): SimEnv => ({
  phase: 'day',
  speed: 1,
  walkRangeOf: () => RANGE,
  profileOf: (sp) => profileFor(SPECIES[sp]),
  nocturnalOf: (sp) => SPECIES[sp].nocturnal ?? false,
  traitTable: BEHAVIOR_TRAITS,
  rules,
  slotX: (i) => slotX(i, RANGE),
})

/** Skin slots from spec 6; `wear` reads only the slot. Real defs arrive with the sprites. */
const SKIN_SLOT: Record<string, SkinSlot> = {
  flower: 'head',
  ribbon: 'neck',
  scarf: 'neck',
  sunglasses: 'head',
  hardhat: 'head',
  candy: 'hand',
  handlamp: 'hand',
  backpack: 'back',
}
const SKIN_DEFS = Object.fromEntries(
  Object.entries(SKIN_SLOT).map(([id, slot]) => [id, { id, slot } as SkinDef]),
)

const catalogFor = (rules: EconomyRules): SaveCatalog => ({
  species: Object.keys(SPECIES),
  skins: Object.keys(rules.skins),
  kinds: ARTIFACT_KINDS,
  variants: Object.fromEntries(Object.entries(SPECIES).map(([id, sp]) => [id, allVariants(sp)])),
  relics: RELICS.map((r) => r.id),
})

/** What closing and reopening the game does: the village goes through the save text and back. */
function reopen(state: VillageState, rules: EconomyRules): VillageState {
  const text = JSON.stringify(toSnapshot(state, RANGE, 0))
  const snap = parseSnapshot(text, catalogFor(rules))
  if (!snap) throw new Error('the reference player saved a village it cannot read back')
  return fromSnapshot(snap, RANGE)
}

const count = (home: Homestead, kind: ArtifactKind): number =>
  home.artifacts.filter((a) => a.kind === kind).length

const freeSlot = (home: Homestead): SlotRef | undefined => {
  for (let lane = 0; lane < SLOT_LANES; lane++)
    for (let i = 0; i < SLOT_COLS; i++)
      if (!home.artifacts.some((a) => a.lane === lane && a.i === i))
        return { lane: lane as 0 | 1 | 2, i }
  return undefined
}

const ok = <T>(r: T | string): T | undefined => (typeof r === 'string' ? undefined : r)

/** Building `kind` when there is a free slot, below max and affordable. */
const tryBuild = (
  home: Homestead,
  kind: ArtifactKind,
  rules: EconomyRules,
): Homestead | undefined => {
  const at = freeSlot(home)
  return at && ok(build(home, kind, at, rules))
}

/** Full garden: the cheaper of raising the lowest den and building a new one. */
function growGarden(home: Homestead, rules: EconomyRules): Homestead | undefined {
  const dens = home.artifacts.filter((a) => a.kind === 'den')
  const steps = rules.artifacts.den.upgrade ?? []
  const low = dens
    .filter((a) => (a.stage ?? 1) < rules.artifacts.den.stages)
    .sort((a, b) => (a.stage ?? 1) - (b.stage ?? 1))[0] as Artifact | undefined
  const options: { price: number; buy: () => Homestead | undefined }[] = []
  if (low) {
    options.push({ price: steps[(low.stage ?? 1) - 1], buy: () => ok(upgrade(home, low, rules)) })
  }
  if (dens.length < rules.artifacts.den.max) {
    options.push({
      price: costOf(rules, 'den', dens.length),
      buy: () => tryBuild(home, 'den', rules),
    })
  }
  options.sort((a, b) => a.price - b.price)
  return options[0]?.buy()
}

/** One acorn purchase in the reference order, or undefined when nothing can be bought. */
function buyOne(state: VillageState, rules: EconomyRules): Homestead | undefined {
  const home = state.home
  const steps: (() => Homestead | undefined)[] = [
    () => (count(home, 'den') === 0 ? tryBuild(home, 'den', rules) : undefined),
    () => (count(home, 'tree') === 0 ? tryBuild(home, 'tree', rules) : undefined),
    () => tryBuild(home, 'well', rules),
    () =>
      state.residents.length >= capacity(home, rules) && capacity(home, rules) < rules.capacityMax
        ? growGarden(home, rules)
        : undefined,
    () => tryBuild(home, 'tree', rules),
    () => {
      const decor = (['bench', 'lantern', 'tunnel'] as const)
        .filter((k) => count(home, k) < rules.artifacts[k].max)
        .sort((a, b) => costOf(rules, a, count(home, a)) - costOf(rules, b, count(home, b)))
      for (const k of decor) {
        const h = tryBuild(home, k, rules)
        if (h) return h
      }
      return undefined
    },
  ]
  for (const step of steps) {
    const h = step()
    if (h) return h
  }
  return undefined
}

/** Pets everyone it can, invites while it can, buys until nothing is left, unlocks and wears skins. */
function act(
  state: VillageState,
  nowMs: number,
  rules: EconomyRules,
  heartWaits: Set<number>,
): VillageState {
  let s = state
  for (const r of s.residents) s = pet(s, r.id, nowMs, rules).state
  for (;;) {
    const joined = invite(s, JOIN, envFor(rules), rules)
    if (typeof joined === 'string') {
      // The next join number had to wait on hearts (a full house is not a wait).
      if (joined === 'short') heartWaits.add(s.home.joins + 1)
      break
    }
    s = joined.state
  }
  for (let h = buyOne(s, rules); h; h = buyOne(s, rules)) s = { ...s, home: h }
  const locked = Object.keys(rules.skins)
    .filter((id) => !s.home.unlockedSkins.includes(id))
    .sort((a, b) => rules.skins[a] - rules.skins[b])
  for (const id of locked) {
    const h = ok(unlock(s.home, id, rules))
    if (!h) continue
    s = { ...s, home: h }
    const worn = ok(wear(h, s.residents[0].id, id, SKIN_DEFS))
    if (worn) s = { ...s, home: worn }
  }
  return s
}

function logOf(day: number, s: VillageState, rules: EconomyRules): DayLog {
  const built = Object.fromEntries(ARTIFACT_KINDS.map((k) => [k, count(s.home, k)])) as Record<
    ArtifactKind,
    number
  >
  const kinds = ARTIFACT_KINDS.filter((k) => built[k] > 0).length
  const skins = s.home.unlockedSkins.length
  const residents = s.residents.length
  return {
    day,
    residents,
    kinds,
    skins,
    inventory: { ...s.home.inventory },
    complete:
      residents >= rules.capacityMax &&
      kinds === ARTIFACT_KINDS.length &&
      skins === Object.keys(rules.skins).length,
    built,
  }
}

/**
 * The reference player of spec 4.3: day 1 one 20-minute visit, then two 10-minute visits a day,
 * eight hours of time away before every visit after the first: the game is saved and reopened
 * (`reopen`), then `applyOffline` pays the time away. One log per day,
 * taken at the end of its last visit. `heartWaits` lists the join numbers whose invite was refused
 * `'short'` at least once.
 */
export function runPlayer(
  seed: number,
  days: number,
  rules: EconomyRules,
): { days: DayLog[]; at10min: DayLog; heartWaits: number[] } {
  const env = envFor(rules)
  const rng = mulberry32(seed)
  let s = createHomeVillage(seed, JOIN, rules)
  let now = 0
  let at10min: DayLog | undefined
  const heartWaits = new Set<number>()
  const logs: DayLog[] = []
  for (let day = 1; day <= days; day++) {
    const visits = day === 1 ? [20 * MIN] : [10 * MIN, 10 * MIN]
    for (const length of visits) {
      if (now > 0) {
        s = applyOffline(reopen(s, rules), GAP_MS, rules, rng).state
        now += GAP_MS
      }
      for (let t = 0; t < length; t += DT) {
        if (t % ACT_EVERY_MS === 0) s = act(s, now, rules, heartWaits)
        s = stepVillage(s, DT, env, rng).state
        now += DT
        if (day === 1 && t + DT === 10 * MIN) at10min = logOf(1, s, rules)
      }
      s = act(s, now, rules, heartWaits)
    }
    logs.push(logOf(day, s, rules))
  }
  return {
    days: logs,
    at10min: at10min ?? logOf(1, s, rules),
    heartWaits: [...heartWaits].sort((a, b) => a - b),
  }
}

/** Average gain per hour of `state` left on for `hours`: no petting, no buying. */
export function hourlyOnline(
  state: VillageState,
  hours: number,
  rules: EconomyRules,
  seed: number,
): Reward {
  const env = envFor(rules)
  const rng = mulberry32(seed)
  let s = state
  const steps = (hours * 3_600_000) / DT
  for (let k = 0; k < steps; k++) s = stepVillage(s, DT, env, rng).state
  const per = (r: keyof Inventory): number =>
    (s.home.inventory[r] - state.home.inventory[r]) / hours
  return { acorn: per('acorn'), glint: per('glint'), heart: per('heart') }
}

/** Sixty minutes of a one-resident village with no buildings, petting every 5 s. */
export function bareHour(
  seed: number,
  rules: EconomyRules,
): { before: Inventory; after: Inventory } {
  const env = envFor(rules)
  const rng = mulberry32(seed)
  const start = createHomeVillage(seed, JOIN, rules)
  let s = start
  for (let t = 0; t < 60 * MIN; t += DT) {
    if (t % ACT_EVERY_MS === 0) for (const r of s.residents) s = pet(s, r.id, t, rules).state
    s = stepVillage(s, DT, env, rng).state
  }
  return { before: start.home.inventory, after: s.home.inventory }
}

/** Twelve residents, three trees, one well (and dens to house them). */
export function fullVillage(seed: number, rules: EconomyRules): VillageState {
  const s0 = createHomeVillage(seed, JOIN, rules)
  const dens: Artifact[] = [3, 3, 3, 2].map((stage, i) => ({
    kind: 'den',
    lane: 0,
    i,
    stage,
    spent: 0,
  }))
  const works: Artifact[] = [
    { kind: 'tree', lane: 1, i: 0, stock: 0, spent: 0 },
    { kind: 'tree', lane: 1, i: 2, stock: 0, spent: 0 },
    { kind: 'tree', lane: 2, i: 1, stock: 0, spent: 0 },
    { kind: 'well', lane: 2, i: 3, stock: 0, spent: 0 },
  ]
  let s: VillageState = {
    ...s0,
    home: {
      ...s0.home,
      artifacts: [...dens, ...works],
      inventory: { acorn: 0, glint: 0, heart: 1000 },
    },
  }
  while (s.residents.length < rules.capacityMax) {
    const r = invite(s, JOIN, envFor(rules), rules)
    if (typeof r === 'string') throw new Error(`invite refused: ${r}`)
    s = r.state
  }
  return { ...s, home: { ...s.home, inventory: { acorn: 0, glint: 0, heart: 0 } } }
}
