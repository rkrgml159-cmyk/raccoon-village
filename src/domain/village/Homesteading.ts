import { gain, type Resource } from '../economy/Inventory'
import type { ArtifactKind, EconomyRules } from '../economy/Rules'
import { artifactAt, type Artifact, type Homestead } from '../homestead/Homestead'
import { sameSlot, type SlotRef } from '../homestead/Slots'
import type { Resident, ResidentState } from '../resident/Resident'
import { DURATION_MS, REACH } from '../resident/UtilityAI'
import { clampX } from './Lanes'

export type HomeAct = 'gather' | 'peek'

/** States that walk to or work at a building or the stash; the village steps them instead of `tick`. */
export const HOME_ACTS: readonly ResidentState[] = ['errand', 'gather', 'peek', 'carry']
/** Residents in these states are not pulled into a duet. */
export const HOME_BUSY: readonly ResidentState[] = ['errand', 'gather', 'peek', 'carry']

const KIND: Record<HomeAct | 'sleep', ArtifactKind> = {
  gather: 'tree',
  peek: 'well',
  sleep: 'den',
}

const isHomeAct = (act: string): act is HomeAct => act === 'gather' || act === 'peek'

/** Beds of the den at `at` not yet claimed by a resident walking to it or sleeping in it. */
export function bedsLeft(home: Homestead, residents: readonly Resident[], at: SlotRef): number {
  const art = artifactAt(home, at)
  if (art?.kind !== 'den') return 0
  const taken = residents.filter(
    (r) => r.errand?.act === 'sleep' && r.errand.at !== undefined && sameSlot(r.errand.at, at),
  ).length
  return (art.stage ?? 1) - taken
}

/** The nearest den (any lane: sleepers are hidden) that still has a bed. */
export function pickDen(
  home: Homestead,
  residents: readonly Resident[],
  x: number,
  slotX: (i: number) => number,
): SlotRef | undefined {
  let best: Artifact | undefined
  for (const a of home.artifacts) {
    if (a.kind !== 'den' || bedsLeft(home, residents, a) < 1) continue
    if (!best || Math.abs(slotX(a.i) - x) < Math.abs(slotX(best.i) - x)) best = a
  }
  return best && { lane: best.lane, i: best.i }
}

/** A bench on `lane` within REACH of `x`, as its x; benches serve their own lane only. */
export function benchX(
  home: Homestead,
  lane: number,
  x: number,
  slotX: (i: number) => number,
): number | undefined {
  const b = home.artifacts.find(
    (a) => a.kind === 'bench' && a.lane === lane && Math.abs(slotX(a.i) - x) <= REACH,
  )
  return b && slotX(b.i)
}

/** One heart for a non-quarrel duet, at most once per pair every `heart.pairEveryMs` of sim time. */
export function duetHeart(
  home: Homestead,
  key: string,
  simMs: number,
  rules: EconomyRules,
): Homestead | undefined {
  const last = home.heartAt[key]
  if (last !== undefined && simMs - last < rules.heart.pairEveryMs) return undefined
  return {
    ...home,
    inventory: gain(home.inventory, 'heart', 1),
    heartAt: { ...home.heartAt, [key]: simMs },
  }
}

const stocked = (home: Homestead, kind: ArtifactKind): Artifact[] =>
  home.artifacts.filter((a) => a.kind === kind && (a.stock ?? 0) >= 1)

/** Base weights for gather / peek: 0 while no tree / well has stock. */
export function homeWeights(
  home: Homestead,
  rules: EconomyRules,
): { gather: number; peek: number } {
  return {
    gather: stocked(home, 'tree').length > 0 ? rules.weights.gather : 0,
    peek: stocked(home, 'well').length > 0 ? rules.weights.peek : 0,
  }
}

/** A stocked building for `act`: the resident's own lane first, then the nearest x. */
export function pickSlot(
  home: Homestead,
  act: HomeAct,
  r: Pick<Resident, 'lane' | 'x'>,
  slotX: (i: number) => number,
): SlotRef | undefined {
  let best: Artifact | undefined
  let bestScore = Infinity
  for (const a of stocked(home, KIND[act])) {
    // Lane mismatch outweighs any distance on screen (x is 0..1).
    const score = (a.lane === r.lane ? 0 : 10) + Math.abs(slotX(a.i) - r.x)
    if (score < bestScore) {
      best = a
      bestScore = score
    }
  }
  return best && { lane: best.lane, i: best.i }
}

/**
 * One step of a `carry` toward `stashX`, at remaining distance / remaining time so it lands by
 * the end of its timer. `done` at the stash, out of time, or at once without a stash.
 */
export function stepCarry(
  r: Resident,
  dtMs: number,
  stashX: number | undefined,
): { r: Resident; done: boolean } {
  if (stashX === undefined) return { r, done: true }
  const stateT = r.stateT - dtMs
  const diff = stashX - r.x
  const x = stateT <= 0 ? stashX : r.x + (diff * dtMs) / r.stateT
  const facing = diff < 0 ? 'left' : diff > 0 ? 'right' : r.facing
  const next: Resident = { ...r, x, facing, stateT }
  return { r: next, done: stateT <= 0 || Math.abs(stashX - x) <= REACH }
}

export interface HomeCtx {
  home: Homestead
  rules: EconomyRules
  slotX: (i: number) => number
  walkSpeed: number
  walkRange: readonly [number, number]
}

export interface HomeStep {
  /** undefined: the act is over or broke off, the resident goes idle. */
  next?: Resident
  home: Homestead
  gained?: { act: HomeAct; resource: Resource }
}

/**
 * One step of a resident in `errand`, `gather` or `peek`. The errand walks to the building
 * (its x is re-read every step) for at most `rules.errandMs`; the act runs `rules.actMs`.
 * Stock is taken when the act ends. A missing or moved building ends either at once.
 * A sleep errand ends at the den in `sleep`, hidden, keeping its errand (the bed) until it wakes.
 */
export function stepHomeAct(r: Resident, dtMs: number, c: HomeCtx, rng: () => number): HomeStep {
  const idle: HomeStep = { home: c.home }
  const e = r.errand
  if (!e?.at) return idle
  const art = artifactAt(c.home, e.at)
  if (!art || e.act === 'carry' || art.kind !== KIND[e.act]) return idle
  const stateT = r.stateT - dtMs
  if (r.state === 'errand') {
    const tx = c.slotX(art.i)
    const diff = tx - r.x
    const step = (c.walkSpeed * dtMs) / 1000
    const x = clampX(r.x + Math.sign(diff) * Math.min(step, Math.abs(diff)), c.walkRange)
    const facing = diff < 0 ? 'left' : diff > 0 ? 'right' : r.facing
    if (Math.abs(tx - x) <= REACH) {
      if (e.act === 'sleep') {
        const [lo, hi] = DURATION_MS.sleep
        const next: Resident = { ...r, x, facing, state: 'sleep', stateT: lo + rng() * (hi - lo) }
        return { next: { ...next, hidden: true }, home: c.home }
      }
      if ((art.stock ?? 0) < 1) return idle
      const [lo, hi] = c.rules.actMs
      return {
        next: { ...r, x, facing, state: e.act, stateT: lo + rng() * (hi - lo) },
        home: c.home,
      }
    }
    if (stateT <= 0) return idle
    return { next: { ...r, x, facing, stateT }, home: c.home }
  }
  const stock = c.rules.artifacts[art.kind].stock
  if (!isHomeAct(e.act) || !stock) return idle
  if (stateT > 0) return { next: { ...r, stateT }, home: c.home }
  if ((art.stock ?? 0) < 1) return idle
  const home: Homestead = {
    ...c.home,
    inventory: gain(c.home.inventory, stock.gives, 1),
    artifacts: c.home.artifacts.map((a) => (a === art ? { ...a, stock: (a.stock ?? 0) - 1 } : a)),
  }
  return { home, gained: { act: e.act, resource: stock.gives } }
}
