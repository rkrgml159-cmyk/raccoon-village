import { describe, expect, it } from 'vitest'
import { ECONOMY } from '@domain/sprites/catalog'
import { completeVillage, runStory, type StoryDayLog } from './harness'

const SEEDS = [1, 2, 3, 4, 5]
const SLOW = 240_000
const firstDay = (days: StoryDayLog[], ok: (d: StoryDayLog) => boolean) => days.find(ok)?.day

describe.each(SEEDS)('a new village with its story, seed %i (M3a 7)', (seed) => {
  let cached: ReturnType<typeof runStory> | undefined
  const run = () => (cached ??= runStory(seed, 21, ECONOMY))
  it(
    'chapters 1 and 2 on day 1',
    () => expect(run().days[0].chapter).toBeGreaterThanOrEqual(2),
    SLOW,
  )
  it(
    'chapter 3 on day 8-9; chapters and relics survive every reopen and never go back',
    () => {
      const { days } = run()
      const ch3 = firstDay(days, (d) => d.chapter >= 3)!
      expect(ch3).toBeGreaterThanOrEqual(8)
      expect(ch3).toBeLessThanOrEqual(9)
      for (let i = 1; i < days.length; i++) {
        expect(days[i].chapter).toBeGreaterThanOrEqual(days[i - 1].chapter)
        expect(days[i].relics).toBeGreaterThanOrEqual(days[i - 1].relics)
      }
    },
    SLOW,
  )
  it(
    'ten relics between day 7 and day 21',
    () => {
      const d = firstDay(run().days, (x) => x.relics >= 10)!
      // Seed 5 sits on this day-7 floor: a change to stepVillage's rng order can fail it for a reason unrelated to pacing.
      expect(d).toBeGreaterThanOrEqual(7)
      expect(d).toBeLessThanOrEqual(21)
    },
    SLOW,
  )
  it(
    'chapter 4 on day 8-21',
    () => {
      const d = firstDay(run().days, (x) => x.chapter === 4)!
      expect(d).toBeGreaterThanOrEqual(8)
      expect(d).toBeLessThanOrEqual(21)
    },
    SLOW,
  )
  it(
    'still complete for the first time on day 13-15, invites still wait on hearts (Pacing.test.ts targets)',
    () => {
      const d = firstDay(run().days, (x) => x.complete)!
      expect(d).toBeGreaterThanOrEqual(13)
      expect(d).toBeLessThanOrEqual(15)
      expect(run().heartWaits.length).toBeGreaterThanOrEqual(3)
    },
    SLOW,
  )
})

describe.each(SEEDS)('a finished M2c village, seed %i', (seed) => {
  it(
    'reaches ten relics within 30 days by peeking and foraging alone',
    () => {
      const { days } = runStory(seed, 30, ECONOMY, {
        start: completeVillage(seed, ECONOMY),
        buy: false,
      })
      expect(firstDay(days, (x) => x.relics >= 10)).toBeLessThanOrEqual(30)
    },
    SLOW,
  )
})
