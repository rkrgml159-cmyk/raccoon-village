import { gain, type Resource } from '../economy/Inventory'
import type { ArtifactKind, EconomyRules } from '../economy/Rules'
import { artifactAt, type Artifact, type Homestead } from '../homestead/Homestead'
import type { SlotRef } from '../homestead/Slots'
import type { Resident, ResidentState } from '../resident/Resident'
import { REACH } from '../resident/UtilityAI'
import { clampX } from './Lanes'

export type HomeAct = 'gather' | 'peek'

/** States that walk to or work at a building; the village steps them instead of `tick`. */
export const HOME_ACTS: readonly ResidentState[] = ['errand', 'gather', 'peek']
/** Residents in these states are not pulled into a duet. */
export const HOME_BUSY: readonly ResidentState[] = ['errand', 'gather', 'peek', 'carry']

const KIND: Record<HomeAct, ArtifactKind> = { gather: 'tree', peek: 'well' }

const isHomeAct = (act: string): act is HomeAct => act === 'gather' || act === 'peek'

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
 */
export function stepHomeAct(r: Resident, dtMs: number, c: HomeCtx, rng: () => number): HomeStep {
  const idle: HomeStep = { home: c.home }
  const e = r.errand
  if (!e?.at || !isHomeAct(e.act)) return idle
  const art = artifactAt(c.home, e.at)
  const stock = art && c.rules.artifacts[art.kind].stock
  if (!art || art.kind !== KIND[e.act] || !stock) return idle
  const stateT = r.stateT - dtMs
  if (r.state === 'errand') {
    const tx = c.slotX(art.i)
    const diff = tx - r.x
    const step = (c.walkSpeed * dtMs) / 1000
    const x = clampX(r.x + Math.sign(diff) * Math.min(step, Math.abs(diff)), c.walkRange)
    const facing = diff < 0 ? 'left' : diff > 0 ? 'right' : r.facing
    if (Math.abs(tx - x) <= REACH) {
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
  if (stateT > 0) return { next: { ...r, stateT }, home: c.home }
  if ((art.stock ?? 0) < 1) return idle
  const home: Homestead = {
    ...c.home,
    inventory: gain(c.home.inventory, stock.gives, 1),
    artifacts: c.home.artifacts.map((a) => (a === art ? { ...a, stock: (a.stock ?? 0) - 1 } : a)),
  }
  return { home, gained: { act: e.act, resource: stock.gives } }
}
