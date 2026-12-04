import { mulberry32 } from '../rng'
import type { EconomyRules } from '../economy/Rules'
import { pickWeighted } from '../village/Village'
import type { VillageState } from '../village/Simulation'
import type { RelicDef } from './RelicData'
import { addRelic, growth, type StoryState } from './Story'

export const PICK_PRIME = 104729
export const CHANCE_PRIME = 6151

/** A roll in [0, 1) fixed by the village seed and a salt; never the simulation rng. */
export const relicChance = (seed: number, salt: number): number =>
  mulberry32((seed ^ 0x9e37) + CHANCE_PRIME * salt)()

/** Which relic is found next: a weighted pick among the dig relics not found yet. */
export function pickRelic(
  seed: number,
  story: StoryState,
  table: readonly RelicDef[],
): string | undefined {
  const left = table.filter((r) => r.from === 'dig' && !story.relics.includes(r.id))
  if (left.length === 0) return undefined
  const rng = mulberry32(seed + PICK_PRIME * (story.relics.length + 1))
  const weight = new Map(left.map((r) => [r.id, r.weight]))
  return pickWeighted(
    left.map((r) => r.id),
    (id) => weight.get(id)!,
    rng,
  )
}

/** Building up past the old peak rolls once; the same state when there is nothing to roll. */
export function rollBuildRelic(
  state: VillageState,
  rules: EconomyRules,
  table: readonly RelicDef[],
): { state: VillageState; relic?: string } {
  const { story } = state
  const g = growth(state.home)
  if (!story || g <= story.peak) return { state }
  const raised = { ...story, peak: g }
  const relic =
    relicChance(state.home.seed, g) < rules.relics.onBuild
      ? pickRelic(state.home.seed, raised, table)
      : undefined
  return {
    state: { ...state, story: relic === undefined ? raised : addRelic(raised, relic) },
    ...(relic === undefined ? {} : { relic }),
  }
}
