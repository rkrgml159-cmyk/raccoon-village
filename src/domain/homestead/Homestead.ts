import { gain, spend, type Inventory } from '../economy/Inventory'
import { costOf, type ArtifactKind, type EconomyRules } from '../economy/Rules'
import type { Resident } from '../resident/Resident'
import { sameSlot, slotKey, validSlot, type SlotRef } from './Slots'

export interface Artifact extends SlotRef {
  kind: ArtifactKind
  stage?: number
  stock?: number
  spent: number
}

export type SkinSlot = 'head' | 'hand' | 'neck' | 'back'
export type SkinSet = Partial<Record<SkinSlot, string>>

export interface Homestead {
  seed: number
  joins: number
  inventory: Inventory
  artifacts: Artifact[]
  unlockedSkins: string[]
  skins: Record<string, SkinSet>
  pettedAt: Record<string, number>
  /** pairKey -> sim ms. Not saved. */
  heartAt: Record<string, number>
}

export type Refusal = 'occupied' | 'max' | 'short' | 'capacity' | 'bigBeds' | 'invalid'

export interface Census {
  residents: number
  /** Residents of the big species (quad-l, quad-deer). */
  big: number
}

export function emptyHome(seed: number, start: Inventory): Homestead {
  return {
    seed,
    joins: 0,
    inventory: { ...start },
    artifacts: [],
    unlockedSkins: [],
    skins: {},
    pettedAt: {},
    heartAt: {},
  }
}

export function artifactAt(home: Homestead, at: SlotRef): Artifact | undefined {
  return home.artifacts.find((a) => sameSlot(a, at))
}

const dens = (home: Homestead): Artifact[] => home.artifacts.filter((a) => a.kind === 'den')

export function beds(home: Homestead): number {
  return dens(home).reduce((n, a) => n + (a.stage ?? 1), 0)
}

export function bigBeds(home: Homestead): number {
  return dens(home).reduce((n, a) => ((a.stage ?? 1) >= 2 ? n + (a.stage ?? 1) : n), 0)
}

export function capacity(home: Homestead, rules: EconomyRules): number {
  return Math.min(rules.capacityMax, 1 + beds(home))
}

export function build(
  home: Homestead,
  kind: ArtifactKind,
  at: SlotRef,
  rules: EconomyRules,
): Homestead | Refusal {
  if (!validSlot(at)) return 'invalid'
  if (artifactAt(home, at)) return 'occupied'
  const rule = rules.artifacts[kind]
  const built = home.artifacts.filter((a) => a.kind === kind).length
  if (built >= rule.max) return 'max'
  const price = costOf(rules, kind, built)
  const inventory = spend(home.inventory, 'acorn', price)
  if (!inventory) return 'short'
  const art: Artifact = { kind, lane: at.lane, i: at.i, spent: price }
  if (kind === 'den') art.stage = 1
  if (rule.stock) art.stock = 0
  return { ...home, inventory, artifacts: [...home.artifacts, art] }
}

export function move(home: Homestead, from: SlotRef, to: SlotRef): Homestead | Refusal {
  if (!validSlot(from) || !validSlot(to)) return 'invalid'
  const art = artifactAt(home, from)
  if (!art) return 'invalid'
  if (artifactAt(home, to)) return 'occupied'
  return {
    ...home,
    artifacts: home.artifacts.map((a) => (a === art ? { ...a, lane: to.lane, i: to.i } : a)),
  }
}

export function upgrade(home: Homestead, at: SlotRef, rules: EconomyRules): Homestead | Refusal {
  if (!validSlot(at)) return 'invalid'
  const art = artifactAt(home, at)
  const steps = art && rules.artifacts[art.kind].upgrade
  if (!art || !steps) return 'invalid'
  const stage = art.stage ?? 1
  if (stage >= rules.artifacts[art.kind].stages) return 'max'
  const price = steps[stage - 1]
  const inventory = spend(home.inventory, 'acorn', price)
  if (!inventory) return 'short'
  return {
    ...home,
    inventory,
    artifacts: home.artifacts.map((a) =>
      a === art ? { ...a, stage: stage + 1, spent: a.spent + price } : a,
    ),
  }
}

/** Full refund. Removing a den is refused when the beds left would not house the residents. */
export function remove(
  home: Homestead,
  at: SlotRef,
  rules: EconomyRules,
  census: Census,
): Homestead | Refusal {
  if (!validSlot(at)) return 'invalid'
  const art = artifactAt(home, at)
  if (!art) return 'invalid'
  const after: Homestead = { ...home, artifacts: home.artifacts.filter((a) => a !== art) }
  if (art.kind === 'den') {
    if (capacity(after, rules) < census.residents) return 'capacity'
    if (bigBeds(after) < census.big) return 'bigBeds'
  }
  return { ...after, inventory: gain(home.inventory, 'acorn', art.spent) }
}

/** Stash pile picture for `acorn`: 0 none (or a bad amount), 1 below levels[0], 2 below levels[1], 3. */
export function stashLevel(acorn: number, levels: [number, number]): 0 | 1 | 2 | 3 {
  if (!(acorn >= 1)) return 0
  return acorn < levels[0] ? 1 : acorn < levels[1] ? 2 : 3
}

/** What the stash pile shows: the inventory less loads still being carried, never below 0. */
export function stashShown(
  inventory: Inventory,
  residents: readonly Resident[],
): { acorn: number; glint: number } {
  let { acorn, glint } = inventory
  for (const r of residents) {
    const e = r.errand
    if (r.state !== 'carry' || !e?.amount) continue
    if (e.load === 'acorn') acorn -= e.amount
    else if (e.load === 'glint') glint -= e.amount
  }
  return { acorn: Math.max(0, acorn), glint: Math.max(0, glint) }
}

/** Slot keys of the dens a resident sleeps in now (hidden inside, not still walking there). */
export function sleeperSlots(residents: readonly Resident[]): Set<string> {
  const keys = new Set<string>()
  for (const r of residents) {
    const e = r.errand
    if (r.hidden && e?.act === 'sleep' && e.at) keys.add(slotKey(e.at))
  }
  return keys
}

/** Refills tree and well stock from sim time; bad or zero time returns `home`. */
export function regenStock(home: Homestead, simDtMs: number, rules: EconomyRules): Homestead {
  if (!Number.isFinite(simDtMs) || simDtMs <= 0) return home
  return {
    ...home,
    artifacts: home.artifacts.map((a) => {
      const s = rules.artifacts[a.kind].stock
      if (!s) return a
      return { ...a, stock: Math.min(s.max, (a.stock ?? 0) + simDtMs / s.everyMs) }
    }),
  }
}
