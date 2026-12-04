import type { BootDeps } from '@app/boot'
import type { EconomyRules } from '@domain/economy/Rules'
import { SLOT_COLS, slotX, stashX } from '@domain/homestead/Slots'
import { fromSnapshot } from '@domain/save/Snapshot'
import { SKINS, SPECIES } from '@domain/sprites/catalog'
import { ensureStory, type StoryClock } from '@domain/story/Story'
import { computeDateContext } from '@domain/time/DateContext'
import type { Clock } from '@domain/time/Clock'
import { resolveVariant } from '@domain/sprites/Palette'
import { allVariants } from '@domain/sprites/SpriteRegistry'
import { demoVillage } from '@domain/village/Demo'
import { createHomeVillage, joinerSpecies } from '@domain/village/Joining'
import { LANES, walkRangeFor } from '@domain/village/Lanes'
import { createVillageState, type VillageState } from '@domain/village/Simulation'
import { createVillage, type VillageInput } from '@domain/village/Village'
import { spriteScale } from '../spriteScale'

/** Walk range when nothing better is known: the landscape visible range. */
export const X_FALLBACK = [0.05, 0.95] as const

export interface RangeCtx {
  view: { width: number; height: number }
  visible: readonly [number, number]
  /** Rig frame width in sprite pixels. */
  frameWidth: (species: string) => number
  /** A village with rules: ranges also reach every slot and the stash. */
  homestead: boolean
}

/**
 * Walk range of a resident: the visible range less half its sprite. With rules it also reaches
 * every slot and the stash, or a wide sprite on a narrow portrait could never get to them.
 */
export function walkRange(
  ctx: RangeCtx,
  species: string,
  lane: 0 | 1 | 2,
  scale: number,
): readonly [number, number] {
  const { view, visible } = ctx
  const display = spriteScale(LANES[lane].scale, view) * scale
  const half = ((ctx.frameWidth(species) / 2) * display) / view.width
  const [lo, hi] = walkRangeFor(visible, half)
  if (!ctx.homestead) return [lo, hi]
  const ends = [slotX(0, visible), slotX(SLOT_COLS - 1, visible), stashX(visible)]
  return [Math.min(lo, ...ends), Math.max(hi, ...ends)]
}

/**
 * Range for an invited resident the scene has not seen yet (`invite` asks before the resident
 * exists): its species from the id, at the widest lane, so the target is inside its real range.
 */
export function joinerRange(ctx: RangeCtx, id: string): readonly [number, number] {
  const species = joinerSpecies(id)
  const def =
    species !== undefined && Object.hasOwn(SPECIES, species) ? SPECIES[species] : undefined
  if (!species || !def) return X_FALLBACK
  const body = Math.max(...allVariants(def).map((v) => resolveVariant(def, v).bodyScale))
  return walkRange(ctx, species, 2, def.scale * body)
}

/** The time and season a story checks its chapters against. */
export function storyClock(clock: Clock): StoryClock {
  const now = clock.now()
  return { now: now.getTime(), season: computeDateContext(now).season }
}

/**
 * A village this page saves gets a story (derived once for a save from before stories); a
 * read-only wallpaper or a spectator village is left as it is.
 */
export function withStory(deps: BootDeps, state: VillageState): VillageState {
  return deps.village === 'saved' ? ensureStory(state, storyClock(deps.clock)) : state
}

/**
 * Which village this page shows (spec 3.2). `?demo=full`, a stored save and a new saved village
 * play by the economy rules; anything else is the spectator village as before, without rules.
 * Calls `session.initial()`, so the scene attaches the session only afterwards.
 */
export function makeVillage(
  deps: BootDeps,
  ctx: { visible: readonly [number, number]; input: VillageInput },
): { state: VillageState; rules?: EconomyRules } {
  const { input, visible } = ctx
  const { rules } = deps
  if (deps.opts.demo === 'full')
    return { state: demoVillage(input.seed, input.n, input, rules, SKINS), rules }
  const snap = deps.session?.initial()
  if (snap) return { state: withStory(deps, fromSnapshot(snap, visible)), rules }
  if (deps.village === 'saved')
    return { state: withStory(deps, createHomeVillage(input.seed, input, rules)), rules }
  return { state: createVillageState(createVillage(input), input.seed) }
}
