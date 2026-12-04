import { describe, expect, it } from 'vitest'
import { TEST_RULES as R } from '../economy/fixtures'
import { BEHAVIOR_TRAITS, RELICS, SPECIES } from '@domain/sprites/catalog'
import { allVariants } from '@domain/sprites/SpriteRegistry'
import { resolveVariant } from '@domain/sprites/Palette'
import { profileFor } from '@domain/resident/UtilityAI'
import { createResident, type Resident } from '@domain/resident/Resident'
import { emptyHome, type Homestead } from '@domain/homestead/Homestead'
import { slotX } from '@domain/homestead/Slots'
import type { ArtifactKind } from '@domain/economy/Rules'
import type { Season } from '@domain/time/DateContext'
import type { SimEnv } from '@domain/village/Simulation'
import { stepVillage } from '@domain/village/Simulation'
import { createHomeVillage, type JoinInput } from '@domain/village/Joining'
import { mulberry32 } from '@domain/rng'
import { bookLayout } from '@domain/story/BookLayout'
import {
  CH3_AFTER_MS,
  addRelic,
  advanceChapter,
  deriveStory,
  ensureStory,
  growth,
  markSeen,
  type StoryClock,
  type StoryState,
} from '@domain/story/Story'

const RANGE = [0.05, 0.95] as const
const JOIN_INPUT: JoinInput = {
  species: SPECIES,
  variantsOf: (_id, sp) => allVariants(sp),
  bodyScaleOf: (id, v) => resolveVariant(SPECIES[id], v).bodyScale,
}
const ENV: SimEnv = {
  phase: 'day',
  speed: 1,
  walkRangeOf: () => RANGE,
  profileOf: (sp) => profileFor(SPECIES[sp]),
  nocturnalOf: (sp) => SPECIES[sp].nocturnal ?? false,
  traitTable: BEHAVIOR_TRAITS,
  rules: R,
  slotX: (i) => slotX(i, RANGE),
}

const DAY = 86_400_000
const T0 = 1_780_000_000_000
const at = (now: number, season: Season = 'winter'): StoryClock => ({ now, season })
const W = at(T0)
function home(...arts: [ArtifactKind, number?][]): Homestead {
  const base = emptyHome(1, { acorn: 0, glint: 0, heart: 0 })
  return {
    ...base,
    artifacts: arts.map(([kind, stage], i) => ({
      kind,
      lane: 0,
      i,
      spent: 0,
      ...(stage ? { stage } : {}),
    })),
  }
}
const res = (...species: string[]): Resident[] =>
  species.map((sp, i) => createResident(`${sp}-${i}`, 0.5, { species: sp }))
const BEAST = Object.keys(SPECIES).find((id) => id !== 'raccoon' && id !== 'human')!
const DIG = RELICS.filter((r) => r.from === 'dig').map((r) => r.id)

describe('growth', () => {
  it('sums stages, a stage-less building counts 1', () => {
    expect(growth(home())).toBe(0)
    expect(growth(home(['den', 3], ['den', 2], ['tree']))).toBe(6)
    expect(growth(home(['well'], ['bench']))).toBe(2)
  })
})

describe('deriveStory', () => {
  it('an empty village is chapter 0', () => {
    const s = deriveStory(home(), res('raccoon'), W)
    expect(s).toEqual({
      chapter: 0,
      relics: [],
      peak: 0,
      firsts: { beast: false, human: false },
      unseen: 0,
    })
    expect('ch2At' in s).toBe(false)
  })
  it('a den: chapter 1 and the spoon, unseen 1', () =>
    expect(deriveStory(home(['den', 1]), res('raccoon'), W)).toMatchObject({
      chapter: 1,
      relics: ['rusty-spoon'],
      peak: 1,
      unseen: 1,
    }))
  it('a den and a well: chapter 2 from now (the v1 fixture shape)', () =>
    expect(
      deriveStory(
        home(['den', 2], ['tree'], ['bench'], ['well']),
        res('raccoon', 'raccoon'),
        at(T0, 'spring'),
      ),
    ).toEqual({
      chapter: 2,
      relics: ['rusty-spoon'],
      ch2At: T0,
      ch2Season: 'spring',
      peak: 5,
      firsts: { beast: false, human: false },
      unseen: 1,
    }))
  it('a well alone stays chapter 0', () =>
    expect(deriveStory(home(['well']), res('raccoon'), W).chapter).toBe(0))
  it('firsts follow who lives there', () =>
    expect(deriveStory(home(), res('raccoon', BEAST, 'human'), W).firsts).toEqual({
      beast: true,
      human: true,
    }))
})

describe('advanceChapter', () => {
  const s0 = deriveStory(home(), res('raccoon'), W)
  const h = home(['den', 1], ['well'])
  const s1 = advanceChapter(s0, h, W)
  const s2 = advanceChapter(s1, h, W)

  it('one step per call (Review Focus 4)', () => {
    expect(s1).toMatchObject({ chapter: 1, relics: ['rusty-spoon'], unseen: 1 })
    expect(s2).toMatchObject({
      chapter: 2,
      relics: ['rusty-spoon'],
      ch2At: T0,
      ch2Season: 'winter',
    })
  })
  it('chapter 3 exactly seven days after chapter 2, with the calendar', () => {
    expect(advanceChapter(s2, h, at(T0 + CH3_AFTER_MS - 1))).toBe(s2)
    expect(advanceChapter(s2, h, at(T0 + CH3_AFTER_MS))).toMatchObject({
      chapter: 3,
      relics: ['rusty-spoon', 'calendar'],
      unseen: 2,
    })
  })
  it('or as soon as the season changes', () =>
    expect(advanceChapter(s2, h, at(T0 + 1, 'spring')).chapter).toBe(3))
  it('a clock set back does not count as seven days', () =>
    expect(advanceChapter(s2, h, at(T0 - DAY))).toBe(s2))
  it('chapter 4 at ten relics, with the translator', () => {
    const s3: StoryState = {
      ...s2,
      chapter: 3,
      relics: ['rusty-spoon', 'calendar', ...DIG.slice(0, 7)],
    }
    expect(advanceChapter(s3, h, W)).toBe(s3)
    const ten = { ...s3, relics: [...s3.relics, DIG[7]] }
    const s4 = advanceChapter(ten, h, W)
    expect(s4.chapter).toBe(4)
    expect(s4.relics).toHaveLength(11)
    expect(s4.relics[10]).toBe('translator')
    expect(advanceChapter(s4, h, at(T0 + 99 * DAY, 'summer'))).toBe(s4)
  })
  it('never goes back when buildings go', () => expect(advanceChapter(s2, home(), W)).toBe(s2))
  it('a den is not enough for chapter 2', () =>
    expect(advanceChapter(s1, home(['den', 1]), W)).toBe(s1))
})

describe('addRelic / ensureStory / stepVillage', () => {
  it('addRelic never repeats', () => {
    const s = addRelic(deriveStory(home(), res('raccoon'), W), 'coin')
    expect(s).toMatchObject({ relics: ['coin'], unseen: 1 })
    expect(addRelic(s, 'coin')).toBe(s)
  })
  it('ensureStory keeps a story and derives a missing one', () => {
    const v = createHomeVillage(3, JOIN_INPUT, R)
    const withStory = ensureStory(v, W)
    expect(withStory.story).toEqual(deriveStory(v.home, v.residents, W))
    expect(ensureStory(withStory, at(T0 + DAY))).toBe(withStory)
  })
  it('a step keeps the story object and adds no key to a village without one', () => {
    const v = ensureStory(createHomeVillage(3, JOIN_INPUT, R), W)
    expect(stepVillage(v, 16, ENV, mulberry32(1)).state.story).toBe(v.story)
    const bare = createHomeVillage(3, JOIN_INPUT, R)
    expect('story' in stepVillage(bare, 16, ENV, mulberry32(1)).state).toBe(false)
  })
  it('a relic found while the book is open is shown and stays seen (Review Focus 3)', () => {
    const v0 = ensureStory(createHomeVillage(3, JOIN_INPUT, R), W)
    const open = { ...v0, story: { ...v0.story!, unseen: 0 } }
    const found = { ...open, story: addRelic(open.story!, 'coin') }
    expect(found.story!.unseen).toBe(1)
    const seen = markSeen(found)
    expect(seen.story!.unseen).toBe(0)
    expect(markSeen(seen)).toBe(seen)
    const bare = createHomeVillage(3, JOIN_INPUT, R)
    expect(markSeen(bare)).toBe(bare)
    expect(
      bookLayout(
        { width: 1920, height: 1080 },
        RELICS.map((r) => r.id),
        new Set(seen.story!.relics),
      ).cells.map((c) => c.key),
    ).toContain('relic:coin')
  })
})
