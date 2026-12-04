import { describe, expect, it } from 'vitest'
import { TEST_RULES as R } from '../economy/fixtures'
import { BEHAVIOR_TRAITS, SPECIES } from '@domain/sprites/catalog'
import { allVariants } from '@domain/sprites/SpriteRegistry'
import { resolveVariant } from '@domain/sprites/Palette'
import type { SpeciesDef } from '@domain/sprites/types'
import { profileFor } from '@domain/resident/UtilityAI'
import { createResident, type Resident } from '@domain/resident/Resident'
import { bigBeds, emptyHome, type Artifact, type Homestead } from '@domain/homestead/Homestead'
import { slotX } from '@domain/homestead/Slots'
import { deriveStory } from '@domain/story/Story'
import type { SimEnv, VillageState } from '@domain/village/Simulation'
import {
  BIG_RIGS,
  census,
  createHomeVillage,
  invite,
  nextSpecies,
  type JoinInput,
} from '@domain/village/Joining'

const RANGE = [0.05, 0.95] as const
const input: JoinInput = {
  species: SPECIES,
  variantsOf: (_id, sp) => allVariants(sp),
  bodyScaleOf: (id, v) => resolveVariant(SPECIES[id], v).bodyScale,
}
const env: SimEnv = {
  phase: 'day',
  speed: 1,
  walkRangeOf: () => RANGE,
  profileOf: (sp) => profileFor(SPECIES[sp]),
  nocturnalOf: (sp) => SPECIES[sp].nocturnal ?? false,
  traitTable: BEHAVIOR_TRAITS,
  rules: R,
  slotX: (i) => slotX(i, RANGE),
}

const den = (i: number, stage: number): Artifact => ({ kind: 'den', lane: 0, i, stage, spent: 0 })

/** A new village with dens of the given stages, extra artifacts and `heart` hearts. */
function village(
  seed: number,
  stages: number[],
  heart: number,
  extra: Artifact[] = [],
): VillageState {
  const s = createHomeVillage(seed, input, R)
  const artifacts = [...stages.map((st, i) => den(i, st)), ...extra]
  return { ...s, home: { ...s.home, artifacts, inventory: { ...s.home.inventory, heart } } }
}

function join(s: VillageState): { state: VillageState; joined: Resident } {
  const r = invite(s, input, env, R)
  if (typeof r === 'string') throw new Error(`refused: ${r}`)
  return r
}

const isBig = (r: Resident): boolean => BIG_RIGS.includes(SPECIES[r.species].rig)
const raccoons = (s: VillageState): number =>
  s.residents.filter((r) => r.species === 'raccoon').length

describe('createHomeVillage', () => {
  it('starts with one raccoon in the middle lane and the start inventory', () => {
    const s = createHomeVillage(7, input, R)
    expect(s.residents).toHaveLength(1)
    const [r] = s.residents
    expect(r.species).toBe('raccoon')
    expect(r.id).toBe('raccoon-1')
    expect(r.lane).toBe(1)
    expect(r.x).toBe(0.5)
    expect(Object.keys(s.minds)).toEqual([r.id])
    expect(s.home.inventory).toEqual(R.start)
    expect(s.home.seed).toBe(7)
    expect(s.home.joins).toBe(0)
    expect(s.home.artifacts).toEqual([])
  })

  it('is deterministic for the same seed', () => {
    expect(createHomeVillage(7, input, R)).toEqual(createHomeVillage(7, input, R))
  })
})

describe('census', () => {
  it('counts residents and the big rigs', () => {
    const rs = ['raccoon', 'black-bear', 'water-deer', 'fox', 'human'].map((species, i) =>
      createResident(`r${i}`, 0.5, { species }),
    )
    expect(census(rs, SPECIES)).toEqual({ residents: 5, big: 2 })
    expect(BIG_RIGS).toEqual(['quad-l', 'quad-deer'])
  })
})

describe('invite', () => {
  it('needs room, then hearts', () => {
    expect(invite(village(7, [], 99), input, env, R)).toBe('capacity')
    expect(invite(village(7, [1], 1), input, env, R)).toBe('short')
  })

  it('first joiner is a raccoon walking in on the middle lane', () => {
    const before = village(7, [1], 2)
    const { state, joined } = join(before)
    expect(state.residents).toHaveLength(2)
    expect(state.home.inventory.heart).toBe(0)
    expect(state.home.joins).toBe(1)
    expect(joined.species).toBe('raccoon')
    expect(joined.id).toBe('raccoon-j1')
    expect(joined.lane).toBe(1)
    expect(joined.state).toBe('walk')
    expect(state.minds[joined.id].traits).toHaveLength(2)
    // the input is untouched
    expect(before.residents).toHaveLength(1)
    expect(before.home.joins).toBe(0)
    expect(before.home.inventory.heart).toBe(2)
  })

  it('is deterministic: the same state invites the same resident', () => {
    for (const seed of [1, 7, 42]) {
      let s = village(seed, [3, 3, 3, 2], 200)
      for (let k = 0; k < 6; k++) s = join(s).state
      const a = join(s)
      const b = join(s)
      const fresh = (() => {
        let t = village(seed, [3, 3, 3, 2], 200)
        for (let k = 0; k < 6; k++) t = join(t).state
        return join(t)
      })()
      expect(a.joined).toEqual(b.joined)
      expect(a.state.minds[a.joined.id]).toEqual(b.state.minds[b.joined.id])
      expect(fresh.joined).toEqual(a.joined)
      expect(fresh.state.minds[fresh.joined.id]).toEqual(a.state.minds[a.joined.id])
    }
  })

  it('fills a 12-resident village keeping the raccoon share and the human rules', () => {
    for (let seed = 1; seed <= 60; seed++) {
      let s = village(seed, [3, 3, 3, 2], 100)
      for (let k = 1; k <= 11; k++) {
        const before = s.residents.length
        const { state, joined } = join(s)
        s = state
        expect(raccoons(s) / s.residents.length).toBeGreaterThanOrEqual(0.6)
        expect(s.residents.filter((r) => r.species === 'human').length).toBeLessThanOrEqual(2)
        if (joined.species === 'human') expect(before).toBeGreaterThanOrEqual(6)
        if (k <= 3) expect(joined.lane).toBe(1)
        expect(joined.id).toBe(`${joined.species}-j${k}`)
      }
      expect(s.residents).toHaveLength(12)
      expect(raccoons(s)).toBe(8)
      expect(invite(s, input, env, R)).toBe('capacity')
      expect(100 - s.home.inventory.heart).toBe(77)
      expect(new Set(s.residents.map((r) => r.id)).size).toBe(12)
    }
  })

  it('keeps big species out without a stage-2 den and within big beds otherwise', () => {
    for (const stages of [
      [1, 1, 1, 1],
      [2, 1, 1, 1],
      [3, 3, 3, 2],
    ]) {
      for (let seed = 1; seed <= 200; seed++) {
        let s = village(seed, stages, 200)
        for (;;) {
          const r = invite(s, input, env, R)
          if (typeof r === 'string') break
          s = r.state
          if (stages[0] === 1) expect(isBig(r.joined)).toBe(false)
          expect(census(s.residents, SPECIES).big).toBeLessThanOrEqual(bigBeds(s.home))
        }
      }
    }
  })

  it('walks in from the tunnel when there is one', () => {
    const tunnel: Artifact = { kind: 'tunnel', lane: 2, i: 3, spent: 0 }
    const { joined } = join(village(7, [1], 2, [tunnel]))
    expect(joined.x).toBe(slotX(3, RANGE))
    expect(joined.targetX).toBeGreaterThanOrEqual(RANGE[0])
    expect(joined.targetX).toBeLessThanOrEqual(RANGE[1])
  })

  it('otherwise walks in from the walk-range end nearest its target', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { joined } = join(village(seed, [1], 2))
      const t = joined.targetX as number
      expect(t).toBeGreaterThanOrEqual(RANGE[0])
      expect(t).toBeLessThanOrEqual(RANGE[1])
      expect(joined.x).toBe(t - RANGE[0] <= RANGE[1] - t ? RANGE[0] : RANGE[1])
      expect(joined.facing).toBe(t < joined.x ? 'left' : 'right')
      expect(joined.stateT).toBeGreaterThan(0)
    }
  })
})

describe('invite lanes', () => {
  it('after the middle-lane joins, 12 residents sit 4/4/4', () => {
    for (let seed = 1; seed <= 5; seed++) {
      let s = village(seed, [3, 3, 3, 2], 100)
      for (let k = 1; k <= 11; k++) {
        const { state, joined } = join(s)
        s = state
        if (k <= 3) expect(joined.lane).toBe(1)
      }
      const n = [0, 1, 2].map((l) => s.residents.filter((r) => r.lane === l).length)
      expect(n).toEqual([4, 4, 4])
    }
  })
})

describe('nextSpecies', () => {
  const sp = (rig: string, share: number): SpeciesDef => ({
    name: 'x',
    rig,
    scale: 1,
    share,
    voice: { syllables: ['aa', 'bb'], marks: ['?', '…', '!'], maxSyllables: 2 },
    palettes: {},
  })
  const home = (joins: number, artifacts: Artifact[] = []): Homestead => ({
    ...emptyHome(3, R.start),
    joins,
    artifacts,
  })
  const crowd = (n: number): Resident[] =>
    Array.from({ length: n }, (_, i) => createResident(`raccoon-${i}`))

  it('first two joiners are raccoons', () => {
    const fox = { raccoon: sp('raccoon', 0), fox: sp('quad-s', 5) }
    expect(nextSpecies(home(0), crowd(1), fox)).toBe('raccoon')
    expect(nextSpecies(home(1), crowd(2), fox)).toBe('raccoon')
    expect(nextSpecies(home(2), crowd(3), fox)).toBe('fox')
  })

  it('big species need a free big bed', () => {
    const bear = { raccoon: sp('raccoon', 0), bear: sp('quad-l', 1) }
    expect(nextSpecies(home(2, [den(0, 1)]), crowd(3), bear)).toBe('raccoon')
    expect(nextSpecies(home(2, [den(0, 2)]), crowd(3), bear)).toBe('bear')
  })

  it('humans only from six residents', () => {
    const human = { raccoon: sp('raccoon', 0), human: sp('biped', 1) }
    expect(nextSpecies(home(2), crowd(5), human)).toBe('raccoon')
    expect(nextSpecies(home(5), crowd(6), human)).toBe('human')
  })

  it('a raccoon when another species would drop the share below 60%', () => {
    const fox = { raccoon: sp('raccoon', 0), fox: sp('quad-s', 5) }
    const mixed = [...crowd(3), createResident('fox-j3', 0.5, { species: 'fox' })]
    // 3 raccoons of 5 after the join: 0.6 -> fox; one more fox would make 3 / 6
    expect(nextSpecies(home(3), mixed, fox)).toBe('fox')
    const two = [...mixed, createResident('fox-j4', 0.5, { species: 'fox' })]
    expect(nextSpecies(home(4), two, fox)).toBe('raccoon')
  })
  it('the chapter gates the pool (M3a 5)', () => {
    const fox = { raccoon: sp('raccoon', 0), fox: sp('quad-s', 5) }
    const human = { raccoon: sp('raccoon', 0), human: sp('biped', 1) }
    const both = { raccoon: sp('raccoon', 0), fox: sp('quad-s', 5), human: sp('biped', 1000) }
    expect(nextSpecies(home(2), crowd(3), fox, 0)).toBe('raccoon')
    expect(nextSpecies(home(2), crowd(3), fox, 1)).toBe('raccoon')
    expect(nextSpecies(home(2), crowd(3), fox, 2)).toBe('fox')
    expect(nextSpecies(home(5), crowd(6), human, 2)).toBe('raccoon')
    expect(nextSpecies(home(5), crowd(6), both, 2)).toBe('fox')
    expect(nextSpecies(home(5), crowd(6), human, 3)).toBe('human')
    expect(nextSpecies(home(5), crowd(6), human)).toBe('human')
  })
})

describe('invite and the story', () => {
  it('invite follows the story chapter', () => {
    let s = village(7, [3, 3], 99)
    s = join(join(s).state).state // joins 1-2 are raccoons anyway
    const base = deriveStory(s.home, s.residents, { now: 0, season: 'winter' })
    const ch1 = { ...s, story: { ...base, chapter: 1 as const } }
    expect(join(ch1).joined.species).toBe('raccoon')
    const ch2 = { ...s, story: { ...base, chapter: 2 as const } }
    const want = nextSpecies(ch2.home, ch2.residents, SPECIES, 2)
    expect(want).not.toBe('raccoon')
    expect(want).not.toBe('human')
    expect(join(ch2).joined.species).toBe(want)
    // no story: the chapter-less path, same species and same draws as before
    expect(join(s).joined.species).toBe(nextSpecies(s.home, s.residents, SPECIES))
  })
})
