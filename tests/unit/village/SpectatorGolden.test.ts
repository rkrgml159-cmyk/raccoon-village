import { describe, expect, it } from 'vitest'
import { BEHAVIOR_TRAITS, SPECIES } from '@domain/sprites/catalog'
import { allVariants } from '@domain/sprites/SpriteRegistry'
import { resolveVariant } from '@domain/sprites/Palette'
import { profileFor } from '@domain/resident/UtilityAI'
import { mulberry32 } from '@domain/rng'
import type { Phase } from '@domain/time/DateContext'
import { createVillage } from '@domain/village/Village'
import { createVillageState, stepVillage, type SimEnv } from '@domain/village/Simulation'

/**
 * Spectator villages (no `rules`) must run exactly as before M2c. The expected values were taken
 * from the pre-M2c code (b9c2da2). Only fields that existed then are compared, never key sets.
 */
const STEPS = 6000
const DT = 250

function summarize(seed: number, phase: Phase) {
  const residents = createVillage({
    seed,
    n: 12,
    species: SPECIES,
    variantsOf: (_id, sp) => allVariants(sp),
    bodyScaleOf: (id, v) => resolveVariant(SPECIES[id], v).bodyScale,
    halfWidthOf: () => 0.02,
  })
  let state = createVillageState(residents, seed)
  const env: SimEnv = {
    phase,
    speed: 4,
    walkRangeOf: () => [0.05, 0.95],
    profileOf: (sp) => profileFor(SPECIES[sp]),
    nocturnalOf: (sp) => SPECIES[sp].nocturnal ?? false,
    traitTable: BEHAVIOR_TRAITS,
  }
  const base = mulberry32(seed * 7 + 3)
  let draws = 0
  const rng = (): number => {
    draws++
    return base()
  }
  const events: Record<string, number> = {}
  for (let n = 0; n < STEPS; n++) {
    const r = stepVillage(state, DT, env, rng)
    state = r.state
    for (const e of r.events) events[e.kind] = (events[e.kind] ?? 0) + 1
  }
  return {
    draws,
    simMs: state.simMs,
    residents: state.residents
      .map((r) => `${r.id}:${r.state}:${r.lane}:${r.x.toFixed(6)}`)
      .join('|'),
    duetLog: state.duetLog.length,
    duetTypes: state.duetLog.map((d) => d.type).join(','),
    events,
  }
}

const GOLDEN: Record<string, ReturnType<typeof summarize>> = {
  '1-day': {
    draws: 3689,
    simMs: 6000000,
    residents:
      'raccoon-1:idle:2:0.266189|raccoon-2:sleep:1:0.050000|raccoon-3:sleep:0:0.606265|raccoon-4:sleep:1:0.050000|raccoon-5:idle:0:0.727863|raccoon-6:duet:1:0.112637|raccoon-7:duet:1:0.065000|raccoon-8:idle:2:0.050000|wild-boar-1:sleep:0:0.443845|korean-raccoon-dog-1:sleep:1:0.321748|red-squirrel-1:idle:2:0.325881|human-1:sleep:1:0.192696',
    duetLog: 122,
    duetTypes:
      'greet,greet,greet,greet,greet,greet,greet,greet,greet,chat,greet,greet,chat,greet,greet,chat,chat,greet,greet,chat,greet,chat,greet,greet,chat,greet,greet,chat,chat,greet,greet,greet,greet,greet,greet,chat,greet,greet,greet,chat,greet,greet,greet,greet,greet,greet,chat,greet,sitTogether,greet,greet,chat,greet,chat,greet,greet,greet,chat,chat,greet,greet,chat,groom,greet,chat,chat,greet,greet,chat,chat,chat,chat,greet,greet,greet,chat,greet,greet,chat,greet,sitTogether,sitTogether,greet,greet,chat,greet,sitTogether,chat,greet,greet,greet,greet,chat,chat,sitTogether,greet,chat,greet,chat,greet,chat,chat,chat,greet,chat,chat,chat,chat,chat,groom,chat,chat,sitTogether,greet,chat,chat,groom,chat,sitTogether,chat,chat,groom',
    events: { state: 1757, duetStart: 123, speak: 368, duetStep: 259, duetEnd: 122, icon: 157 },
  },
  '1-night': {
    draws: 3906,
    simMs: 6000000,
    residents:
      'raccoon-1:idle:2:0.758002|raccoon-2:idle:1:0.245995|raccoon-3:idle:0:0.950000|raccoon-4:idle:1:0.301248|raccoon-5:idle:0:0.893137|raccoon-6:sleep:1:0.802810|raccoon-7:idle:1:0.195767|raccoon-8:idle:2:0.804876|wild-boar-1:idle:0:0.950000|korean-raccoon-dog-1:sit:1:0.251884|red-squirrel-1:sleep:2:0.943404|human-1:sleep:1:0.950000',
    duetLog: 109,
    duetTypes:
      'greet,greet,greet,greet,greet,greet,greet,greet,greet,greet,chat,greet,greet,greet,greet,greet,greet,greet,greet,greet,greet,greet,greet,greet,chat,greet,greet,greet,greet,chat,greet,chat,chat,greet,greet,greet,greet,greet,greet,greet,greet,chat,greet,chat,greet,chat,chat,chat,greet,greet,greet,chat,greet,chat,greet,greet,greet,greet,chat,greet,greet,chat,greet,greet,greet,greet,greet,chat,greet,chat,chat,chat,greet,greet,chat,chat,greet,chat,chat,chat,chat,greet,chat,sitTogether,greet,greet,greet,sitTogether,greet,sitTogether,chat,chat,groom,chat,chat,greet,greet,greet,chat,greet,chat,greet,chat,greet,greet,chat,chat,groom,chat',
    events: { state: 1786, icon: 170, duetStart: 109, speak: 318, duetStep: 215, duetEnd: 109 },
  },
  '2-day': {
    draws: 3570,
    simMs: 6000000,
    residents:
      'raccoon-1:sleep:2:0.855888|raccoon-2:sleep:2:0.541845|raccoon-3:forage:1:0.182491|raccoon-4:sit:1:0.228127|raccoon-5:idle:2:0.500000|raccoon-6:idle:0:0.901009|raccoon-7:idle:2:0.098774|raccoon-8:idle:0:0.904349|carrion-crow-1:idle:2:0.050000|otter-1:idle:0:0.050000|weasel-1:sleep:2:0.100995|human-1:sleep:2:0.148906',
    duetLog: 119,
    duetTypes:
      'greet,greet,greet,greet,greet,greet,greet,greet,chat,greet,chat,chat,greet,greet,greet,chat,greet,greet,greet,greet,greet,greet,greet,greet,chat,chat,greet,chat,greet,chat,chat,greet,chat,greet,greet,greet,greet,chat,greet,greet,greet,greet,chat,chat,chat,greet,greet,greet,chat,chat,chat,chat,greet,chat,chat,greet,chat,groom,chat,chat,chat,greet,greet,chat,chat,sitTogether,greet,greet,greet,chat,chat,chat,sitTogether,sitTogether,greet,greet,greet,greet,greet,greet,chat,greet,greet,chat,chat,chat,greet,sitTogether,chat,chat,greet,greet,groom,chat,chat,chat,greet,chat,greet,sitTogether,chat,greet,groom,chat,sitTogether,chat,greet,groom,chat,greet,greet,sitTogether,sitTogether,greet,greet,sitTogether,groom,chat,greet',
    events: { state: 1701, icon: 191, duetStart: 119, speak: 348, duetStep: 247, duetEnd: 119 },
  },
  '2-night': {
    draws: 4159,
    simMs: 6000000,
    residents:
      'raccoon-1:idle:2:0.178191|raccoon-2:approach:2:0.242388|raccoon-3:approach:1:0.241633|raccoon-4:forage:1:0.050000|raccoon-5:duet:2:0.315966|raccoon-6:walk:0:0.155000|raccoon-7:sit:2:0.309278|raccoon-8:sleep:0:0.417438|carrion-crow-1:duet:2:0.258823|otter-1:idle:0:0.050000|weasel-1:sit:2:0.050000|human-1:walk:2:0.295348',
    duetLog: 131,
    duetTypes:
      'greet,greet,greet,greet,greet,greet,chat,greet,greet,greet,chat,greet,chat,greet,greet,greet,greet,chat,greet,greet,greet,greet,greet,greet,chat,greet,greet,greet,greet,greet,greet,greet,greet,greet,chat,greet,greet,greet,greet,chat,greet,greet,greet,chat,greet,greet,greet,greet,greet,greet,chat,greet,greet,chat,chat,chat,chat,greet,chat,greet,chat,chat,sitTogether,chat,greet,chat,chat,greet,greet,greet,chat,greet,chat,chat,greet,greet,groom,greet,chat,greet,greet,sitTogether,greet,greet,greet,greet,chat,greet,greet,chat,chat,chat,greet,chat,sitTogether,greet,chat,greet,greet,greet,chat,sitTogether,chat,sitTogether,chat,greet,greet,greet,chat,chat,sitTogether,chat,greet,chat,chat,sitTogether,chat,greet,greet,greet,greet,greet,chat,sitTogether,groom,chat,greet,chat,sitTogether,groom,chat',
    events: { state: 1941, icon: 196, duetStart: 132, speak: 373, duetStep: 259, duetEnd: 131 },
  },
}

describe('spectator village golden', () => {
  for (const seed of [1, 2])
    for (const phase of ['day', 'night'] as const)
      it(`seed ${seed}, ${phase}`, () => {
        expect(summarize(seed, phase)).toEqual(GOLDEN[`${seed}-${phase}`])
      })
})
