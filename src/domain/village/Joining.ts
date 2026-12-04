import { spend } from '../economy/Inventory'
import { inviteCost, type EconomyRules } from '../economy/Rules'
import {
  bigBeds,
  capacity,
  emptyHome,
  type Census,
  type Homestead,
  type Refusal,
} from '../homestead/Homestead'
import { initialNeeds } from '../mind/Needs'
import { assignTraits } from '../mind/Traits'
import { createResident, type Resident } from '../resident/Resident'
import { mulberry32 } from '../rng'
import type { Chapter } from '../story/Story'
import type { SpeciesDef } from '../sprites/types'
import { createVillageState, type SimEnv, type VillageState } from './Simulation'
import { MAX_HUMANS, RACCOON_RATIO, createVillage, pickLaneSpread, pickWeighted } from './Village'

/** Rigs of the big species: they need a bed in a den of stage 2 or more. */
export const BIG_RIGS: readonly string[] = ['quad-l', 'quad-deer']

/** Humans join only once the village has this many residents. */
const HUMANS_FROM = 6
/** Joiners up to this number stay in the middle lane, so they can meet the first raccoon. */
const MIDDLE_LANE_JOINS = 3

/** Id of the `n`th invited resident, of species `kind`. */
export function joinId(kind: string, n: number): string {
  return `${kind}-j${n}`
}

/** Species of an invited resident from its id (`joinId`); undefined for any other id. */
export function joinerSpecies(id: string): string | undefined {
  return /^(.+)-j\d+$/.exec(id)?.[1]
}

export interface JoinInput {
  species: Record<string, SpeciesDef>
  variantsOf: (id: string, sp: SpeciesDef) => string[]
  bodyScaleOf: (id: string, variant: string) => number
}

const isBig = (r: Resident, species: Record<string, SpeciesDef>): boolean =>
  BIG_RIGS.includes(species[r.species]?.rig ?? '')

export function census(residents: Resident[], species: Record<string, SpeciesDef>): Census {
  return { residents: residents.length, big: residents.filter((r) => isBig(r, species)).length }
}

/** A saved village starts with one raccoon in the middle of the middle lane and the start stock. */
export function createHomeVillage(
  seed: number,
  input: JoinInput,
  rules: EconomyRules,
): VillageState {
  const [first] = createVillage({ ...input, seed, n: 1, halfWidthOf: () => 0 })
  const state = createVillageState([{ ...first, x: 0.5, lane: 1 }], seed)
  return { ...state, home: emptyHome(seed, rules.start) }
}

/** Every draw of a join comes from this, so a join depends only on the seed and its number. */
const joinRng = (home: Homestead): (() => number) => mulberry32(home.seed + 7919 * (home.joins + 1))

function pickSpecies(
  home: Homestead,
  residents: Resident[],
  species: Record<string, SpeciesDef>,
  rng: () => number,
  chapter?: Chapter,
): string {
  if (home.joins + 1 <= 2) return 'raccoon'
  // The story gates the pool; a village without a story (chapter undefined) is unchanged.
  if (chapter !== undefined && chapter < 2) return 'raccoon'
  const n = residents.length
  const raccoons = residents.filter((r) => r.species === 'raccoon').length
  if (raccoons / (n + 1) < RACCOON_RATIO) return 'raccoon'
  const humans = residents.filter((r) => r.species === 'human').length
  const bigOk = census(residents, species).big + 1 <= bigBeds(home)
  const pool = Object.keys(species).filter((id) => {
    if (id === 'raccoon' || species[id].share <= 0) return false
    if (id === 'human' && chapter !== undefined && chapter < 3) return false
    if (id === 'human' && (humans >= MAX_HUMANS || n < HUMANS_FROM)) return false
    return bigOk || !BIG_RIGS.includes(species[id].rig)
  })
  return pool.length > 0 ? pickWeighted(pool, (id) => species[id].share, rng) : 'raccoon'
}

/** Species of the next joiner (spec 5.5). */
export function nextSpecies(
  home: Homestead,
  residents: Resident[],
  species: Record<string, SpeciesDef>,
  chapter?: Chapter,
): string {
  return pickSpecies(home, residents, species, joinRng(home), chapter)
}

/**
 * Spends the invite hearts and adds the next resident, walking in from the tunnel or the near end
 * of its walk range. Never mutates `state`; emits no event (the caller shows `joined`).
 */
export function invite(
  state: VillageState,
  input: JoinInput,
  env: SimEnv,
  rules: EconomyRules,
): { state: VillageState; joined: Resident } | Refusal {
  const { home, residents } = state
  if (residents.length >= capacity(home, rules)) return 'capacity'
  const inventory = spend(home.inventory, 'heart', inviteCost(rules, home.joins))
  if (!inventory) return 'short'

  const rng = joinRng(home)
  const kind = pickSpecies(home, residents, input.species, rng, state.story?.chapter)
  const sp = input.species[kind]
  const variants = input.variantsOf(kind, sp)
  const variant = variants[Math.floor(rng() * variants.length)]
  const scale = sp.scale * input.bodyScaleOf(kind, variant)
  const joins = home.joins + 1
  const lane =
    joins <= MIDDLE_LANE_JOINS
      ? 1
      : pickLaneSpread(
          sp,
          [0, 1, 2].map((l) => residents.filter((r) => r.lane === l).length),
          rng,
        )
  const traits = assignTraits(rng)
  const needs = initialNeeds(rng)

  const id = joinId(kind, joins)
  const [lo, hi] = env.walkRangeOf(id)
  const targetX = lo + rng() * (hi - lo)
  const tunnel = home.artifacts.find((a) => a.kind === 'tunnel')
  const x = tunnel && env.slotX ? env.slotX(tunnel.i) : targetX - lo <= hi - targetX ? lo : hi
  const joined: Resident = {
    ...createResident(id, x, { species: kind, variant, lane, scale }),
    state: 'walk',
    targetX,
    stateT: (Math.abs(targetX - x) / env.profileOf(kind).walkSpeed) * 1000,
    facing: targetX < x ? 'left' : 'right',
  }
  return {
    state: {
      ...state,
      residents: [...residents, joined],
      minds: { ...state.minds, [id]: { needs, traits, iconShown: new Set() } },
      home: { ...home, inventory, joins },
    },
    joined,
  }
}
