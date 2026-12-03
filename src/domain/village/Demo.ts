import { costOf, type ArtifactKind, type EconomyRules } from '../economy/Rules'
import { emptyHome, type Artifact, type SkinSet } from '../homestead/Homestead'
import type { SkinDef } from '../skins/Skins'
import { createVillageState, type VillageState } from './Simulation'
import { createVillage, type VillageInput } from './Village'

const PLENTY = 99

/** One of every kind on its own slot; dens of stage 1, 2 and 3. */
const LAYOUT: { kind: ArtifactKind; lane: 0 | 1 | 2; i: number; stage?: number }[] = [
  { kind: 'den', lane: 0, i: 0, stage: 1 },
  { kind: 'den', lane: 0, i: 2, stage: 2 },
  { kind: 'den', lane: 0, i: 4, stage: 3 },
  { kind: 'tree', lane: 1, i: 1 },
  { kind: 'well', lane: 1, i: 3 },
  { kind: 'bench', lane: 2, i: 0 },
  { kind: 'lantern', lane: 2, i: 2 },
  { kind: 'tunnel', lane: 2, i: 4 },
]

/**
 * A full village for screenshots and power runs, built directly (no prices, capacity or invites):
 * `n` residents like the spectator village, every artifact kind, every skin unlocked and worn.
 */
export function demoVillage(
  seed: number,
  n: number,
  input: VillageInput,
  rules: EconomyRules,
  skins: Record<string, SkinDef>,
): VillageState {
  const state = createVillageState(createVillage({ ...input, seed, n }), seed)
  const artifacts = LAYOUT.map(({ kind, lane, i, stage }): Artifact => {
    const rule = rules.artifacts[kind]
    const upgrades = (rule.upgrade ?? []).slice(0, (stage ?? 1) - 1)
    const art: Artifact = {
      kind,
      lane,
      i,
      spent: upgrades.reduce((a, b) => a + b, costOf(rules, kind, 0)),
    }
    if (stage) art.stage = stage
    if (rule.stock) art.stock = rule.stock.max
    return art
  })

  // Hand each skin to the next resident whose slot for it is still free.
  const dressed: Record<string, SkinSet> = {}
  let next = 0
  for (const def of Object.values(skins)) {
    for (let k = 0; k < state.residents.length; k++) {
      const id = state.residents[(next + k) % state.residents.length].id
      const set = (dressed[id] ??= {})
      if (set[def.slot]) continue
      set[def.slot] = def.id
      next = (next + k + 1) % state.residents.length
      break
    }
  }

  const home = emptyHome(seed, { acorn: PLENTY, glint: PLENTY, heart: PLENTY })
  return {
    ...state,
    home: { ...home, artifacts, unlockedSkins: Object.keys(skins), skins: dressed },
  }
}
