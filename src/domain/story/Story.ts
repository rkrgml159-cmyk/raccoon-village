import type { Homestead } from '../homestead/Homestead'
import type { Resident } from '../resident/Resident'
import type { Season } from '../time/DateContext'
import type { VillageState } from '../village/Simulation'
import { FIXED_RELICS } from './RelicData'

export type Chapter = 0 | 1 | 2 | 3 | 4

export interface StoryState {
  chapter: Chapter
  relics: string[]
  /** Epoch ms when chapter 2 began; absent before chapter 2. */
  ch2At?: number
  ch2Season?: Season
  /** Highest `growth(home)` seen so far (stops a relic roll from repeating). */
  peak: number
  firsts: { beast: boolean; human: boolean }
  /** Relics not yet seen in the codex. */
  unseen: number
}

/** `now` is epoch ms. */
export interface StoryClock {
  now: number
  season: Season
}

export const CH3_AFTER_MS = 604_800_000
export const CH4_RELICS = 10

export const isBeast = (species: string): boolean => species !== 'raccoon' && species !== 'human'

export const growth = (home: Homestead): number =>
  home.artifacts.reduce((n, a) => n + (a.stage ?? 1), 0)

export function addRelic(story: StoryState, id: string): StoryState {
  if (story.relics.includes(id)) return story
  return { ...story, relics: [...story.relics, id], unseen: story.unseen + 1 }
}

/** One chapter step at most; the same object when nothing changes. */
export function advanceChapter(story: StoryState, home: Homestead, clock: StoryClock): StoryState {
  const has = (kind: string): boolean => home.artifacts.some((a) => a.kind === kind)
  switch (story.chapter) {
    case 0:
      return has('den') ? addRelic({ ...story, chapter: 1 }, FIXED_RELICS[0]) : story
    case 1:
      return has('well')
        ? { ...story, chapter: 2, ch2At: clock.now, ch2Season: clock.season }
        : story
    case 2: {
      const week = story.ch2At !== undefined && clock.now - story.ch2At >= CH3_AFTER_MS
      return week || clock.season !== story.ch2Season
        ? addRelic({ ...story, chapter: 3 }, FIXED_RELICS[1])
        : story
    }
    case 3:
      return story.relics.length >= CH4_RELICS
        ? addRelic({ ...story, chapter: 4 }, FIXED_RELICS[2])
        : story
    default:
      return story
  }
}

/** Story for a village saved before stories existed. */
export function deriveStory(
  home: Homestead,
  residents: readonly Resident[],
  clock: StoryClock,
): StoryState {
  const base: StoryState = {
    chapter: 0,
    relics: [],
    peak: growth(home),
    firsts: {
      beast: residents.some((r) => isBeast(r.species)),
      human: residents.some((r) => r.species === 'human'),
    },
    unseen: 0,
  }
  // Two steps reach chapter 2 (den, then well); a third would need time.
  const s1 = advanceChapter(base, home, clock)
  return advanceChapter(s1, home, clock)
}

/** The codex was looked at: no relic left unseen; the same object when there was none. */
export function markSeen(state: VillageState): VillageState {
  const { story } = state
  return story && story.unseen > 0 ? { ...state, story: { ...story, unseen: 0 } } : state
}

export function ensureStory(state: VillageState, clock: StoryClock): VillageState {
  return state.story ? state : { ...state, story: deriveStory(state.home, state.residents, clock) }
}
