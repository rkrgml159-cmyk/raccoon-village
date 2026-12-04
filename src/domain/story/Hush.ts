import type { Resident } from '../resident/Resident'
import type { VillageState } from '../village/Simulation'
import { isBeast } from './Story'

/** How long the village stands still for its first beast or first human (behaviour clock). */
export const HUSH_MS = 4000

/**
 * The first beast or first human to join hushes the village (spec 6). Anything else, or a village
 * without a story: `state` itself and no event.
 */
export function welcome(
  state: VillageState,
  joinedId: string,
): { state: VillageState; event?: { kind: 'join'; id: string } } {
  const { story } = state
  const r = state.residents.find((x) => x.id === joinedId)
  if (!story || !r) return { state }
  const kind = isBeast(r.species) ? 'beast' : r.species === 'human' ? 'human' : undefined
  if (!kind || story.firsts[kind]) return { state }
  return {
    state: {
      ...state,
      story: { ...story, firsts: { ...story.firsts, [kind]: true } },
      hush: { id: joinedId, until: state.realMs + HUSH_MS },
    },
    event: { kind: 'join', id: joinedId },
  }
}

/** Stands still during the hush: everyone awake and out of a duet, except the newcomer. */
export function isHushed(state: VillageState, r: Resident): boolean {
  const { hush } = state
  return (
    hush !== undefined &&
    state.realMs < hush.until &&
    r.id !== hush.id &&
    r.state !== 'sleep' &&
    r.state !== 'duet' &&
    !r.hidden
  )
}
