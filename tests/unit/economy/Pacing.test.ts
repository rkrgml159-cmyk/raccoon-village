import { describe, expect, it } from 'vitest'
import { ECONOMY } from '@domain/sprites/catalog'
import { offlineReward } from '@domain/economy/Offline'
import { inviteCost } from '@domain/economy/Rules'
import { bareHour, fullVillage, hourlyOnline, runPlayer } from './harness'

const SEEDS = [1, 2, 3, 4, 5]
const DAYS = 17
const SLOW = 120_000

describe.each(SEEDS)('reference player, seed %i (spec 4.3)', (seed) => {
  const run = (() => {
    let cached: ReturnType<typeof runPlayer> | undefined
    return () => (cached ??= runPlayer(seed, DAYS, ECONOMY))
  })()

  it(
    'first 10 minutes: a den, a tree and a second resident',
    () => {
      const { at10min } = run()
      expect(at10min.built.den).toBeGreaterThanOrEqual(1)
      expect(at10min.built.tree).toBeGreaterThanOrEqual(1)
      expect(at10min.residents).toBeGreaterThanOrEqual(2)
    },
    SLOW,
  )

  it(
    'day 1: 3-4 residents and a well',
    () => {
      const d1 = run().days[0]
      expect(d1.residents).toBeGreaterThanOrEqual(3)
      expect(d1.residents).toBeLessThanOrEqual(4)
      expect(d1.built.well).toBe(1)
    },
    SLOW,
  )

  it(
    'day 7: 6-9 residents, 4-5 kinds, 2-5 skins, not complete',
    () => {
      const d7 = run().days[6]
      expect(d7.residents).toBeGreaterThanOrEqual(6)
      expect(d7.residents).toBeLessThanOrEqual(9)
      expect(d7.kinds).toBeGreaterThanOrEqual(4)
      expect(d7.kinds).toBeLessThanOrEqual(5)
      expect(d7.skins).toBeGreaterThanOrEqual(2)
      expect(d7.skins).toBeLessThanOrEqual(5)
      expect(d7.complete).toBe(false)
    },
    SLOW,
  )

  it(
    'complete for the first time on day 13-15',
    () => {
      const first = run().days.find((d) => d.complete)?.day
      expect(first).toBeGreaterThanOrEqual(13)
      expect(first).toBeLessThanOrEqual(15)
    },
    SLOW,
  )

  it(
    'hearts stay scarce: at most three full house-fills on day 14, and invites wait on them',
    () => {
      const { days, heartWaits } = run()
      const invites = Array.from({ length: ECONOMY.capacityMax - 1 }, (_, n) =>
        inviteCost(ECONOMY, n),
      )
      expect(days[13].inventory.heart).toBeLessThanOrEqual(3 * invites.reduce((a, b) => a + b, 0))
      expect(heartWaits.length).toBeGreaterThanOrEqual(3)
    },
    SLOW,
  )
})

describe('no dead end', () => {
  it.each(SEEDS)('seed %i: no buildings, one resident, an hour of petting still gains', (seed) => {
    const { before, after } = bareHour(seed, ECONOMY)
    expect(after.acorn > before.acorn || after.heart > before.heart).toBe(true)
  })
})

describe('time away vs left on (spec 4.3: 50-100%)', () => {
  it.each(SEEDS)('seed %i: offline / online for acorn and glint in 0.5-1.0', (seed) => {
    // The longest absence the game pays (`elapsedSince` caps it at `offline.capMs`).
    const hours = ECONOMY.offline.capMs / 3_600_000
    const village = fullVillage(seed, ECONOMY)
    const away = offlineReward(village.home, village.residents.length, hours * 3_600_000, ECONOMY)
    const on = hourlyOnline(village, hours, ECONOMY, seed)
    for (const r of ['acorn', 'glint'] as const) {
      const ratio = away[r] / hours / on[r]
      expect(ratio, r).toBeGreaterThanOrEqual(0.5)
      expect(ratio, r).toBeLessThanOrEqual(1)
    }
    // No hearts while away: an absence is capped at 8 h and 12 residents round down to 0 hearts.
    expect(away.heart).toBe(0)
  })
})
