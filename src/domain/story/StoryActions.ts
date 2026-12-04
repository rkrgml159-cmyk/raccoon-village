import type { EconomyRules } from '../economy/Rules'
import type { HomeAction } from '../homestead/DecorMenu'
import type { Resident } from '../resident/Resident'
import type { VillageState } from '../village/Simulation'
import { welcome } from './Hush'
import type { RelicDef } from './RelicData'
import { rollBuildRelic } from './Relics'
import { advanceChapter, type Chapter, type StoryClock } from './Story'

export type StoryEvent =
  | { kind: 'chapter'; to: Chapter }
  | { kind: 'relic'; relic: string; by?: string }
  | { kind: 'join'; id: string }

const awake = (state: VillageState): Resident[] => state.residents.filter((r) => !r.hidden)

/** The awake resident nearest `x`; undefined when everyone is in a den. */
function nearest(state: VillageState, x: number): string | undefined {
  let best: Resident | undefined
  for (const r of awake(state)) if (!best || Math.abs(r.x - x) < Math.abs(best.x - x)) best = r
  return best?.id
}

const relicEvent = (relic: string, by: string | undefined): StoryEvent =>
  by === undefined ? { kind: 'relic', relic } : { kind: 'relic', relic, by }

/** One chapter step; a relic the chapter gave comes after it, over `by`. */
function stepChapter(
  state: VillageState,
  clock: StoryClock,
  by: string | undefined,
  events: StoryEvent[],
): VillageState {
  const story = state.story!
  const next = advanceChapter(story, state.home, clock)
  if (next === story) return state
  events.push({ kind: 'chapter', to: next.chapter })
  if (next.relics.length > story.relics.length) events.push(relicEvent(next.relics.at(-1)!, by))
  return { ...state, story: next }
}

/**
 * What the story makes of a decor action that went through (`next` is `applyAction`'s result):
 * a first beast or human hushes the village, building up may dig a relic, then one chapter step.
 */
export function settleAction(
  prev: VillageState,
  next: VillageState,
  action: HomeAction,
  clock: StoryClock,
  ctx: {
    rules: EconomyRules
    relics: readonly RelicDef[]
    slotX?: (i: number) => number
  },
): { state: VillageState; events: StoryEvent[] } {
  if (!next.story || next === prev) return { state: next, events: [] }
  const events: StoryEvent[] = []
  let state = next
  if (action.a === 'invite' && next.residents.length > prev.residents.length) {
    const w = welcome(state, next.residents.at(-1)!.id)
    state = w.state
    if (w.event) events.push(w.event)
  }
  const built = action.a === 'build' || action.a === 'upgrade' ? action.at : undefined
  const by = built && ctx.slotX ? nearest(state, ctx.slotX(built.i)) : awake(state)[0]?.id
  if (built) {
    const roll = rollBuildRelic(state, ctx.rules, ctx.relics)
    state = roll.state
    if (roll.relic !== undefined) events.push(relicEvent(roll.relic, by))
  }
  return { state: stepChapter(state, clock, by, events), events }
}

/** One chapter step on the clock alone; a relic it gives goes over the first awake resident. */
export function tickStory(
  state: VillageState,
  clock: StoryClock,
): { state: VillageState; events: StoryEvent[] } {
  if (!state.story) return { state, events: [] }
  const events: StoryEvent[] = []
  return { state: stepChapter(state, clock, awake(state)[0]?.id, events), events }
}
