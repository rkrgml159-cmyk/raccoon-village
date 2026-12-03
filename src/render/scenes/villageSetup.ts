import type { BootDeps } from '@app/boot'
import type { EconomyRules } from '@domain/economy/Rules'
import { fromSnapshot } from '@domain/save/Snapshot'
import { SKINS } from '@domain/sprites/catalog'
import { demoVillage } from '@domain/village/Demo'
import { createHomeVillage } from '@domain/village/Joining'
import { createVillageState, type VillageState } from '@domain/village/Simulation'
import { createVillage, type VillageInput } from '@domain/village/Village'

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
  if (snap) return { state: fromSnapshot(snap, visible), rules }
  if (deps.village === 'saved') return { state: createHomeVillage(input.seed, input, rules), rules }
  return { state: createVillageState(createVillage(input), input.seed) }
}
