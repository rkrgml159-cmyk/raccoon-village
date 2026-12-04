import {
  advanceNeeds,
  initialNeeds,
  needIcons,
  relieve,
  type NeedKey,
  type Needs,
} from '../mind/Needs'
import { gain, type Resource } from '../economy/Inventory'
import type { Reward } from '../economy/Offline'
import type { EconomyRules } from '../economy/Rules'
import { artifactAt, emptyHome, regenStock, type Homestead } from '../homestead/Homestead'
import type { SlotRef } from '../homestead/Slots'
import { assignTraits, traitMultiplier, type Trait, type TraitTable } from '../mind/Traits'
import { composeWeights } from '../mind/Weights'
import { mulberry32 } from '../rng'
import { isHushed } from '../story/Hush'
import { pickRelic, relicChance } from '../story/Relics'
import { addRelic, type StoryState } from '../story/Story'
import type { RelicDef } from '../story/RelicData'
import type { Resident, ResidentState } from '../resident/Resident'
import { effectivePhase, tick, type AIContext, type Profile } from '../resident/UtilityAI'
import { inReach, pickTarget, type Candidate } from '../social/Matchmaker'
import {
  CHASE_OFFSET,
  DUET_RULES,
  advanceDuet,
  chooseDuetType,
  startDuet,
  type Duet,
  type DuetCtx,
  type DuetType,
} from '../social/Duets'
import { RelationTable, bandOf, pairKey } from '../social/Relations'
import type { Phase } from '../time/DateContext'
import {
  HOME_ACTS,
  HOME_BUSY,
  bedsLeft,
  benchX,
  duetHeart,
  homeWeights,
  pickDen,
  pickSlot,
  stepCarry,
  stepHomeAct,
} from './Homesteading'
import { clampX } from './Lanes'

export interface Mind {
  needs: Needs
  traits: [Trait, Trait]
  iconShown: Set<NeedKey>
}

/** A duet plus whether the pair had never met when it started. */
export type SimDuet = Duet & { firstMeeting?: boolean }

export interface VillageState {
  residents: Resident[]
  minds: Record<string, Mind>
  relations: RelationTable
  duets: SimDuet[]
  /** pairKey -> simMs the last duet of the pair ended (pacing follows the village clock). */
  lastDuetAt: Record<string, number>
  /** pairKey -> realMs until which the pair avoids each other. */
  avoidUntil: Record<string, number>
  /** pairKey -> realMs of the last unresolved quarrel. */
  quarrelAt: Record<string, number>
  met: Set<string>
  /** Sim clock (dtMs * speed): needs, relation decay, duetLog.at. */
  simMs: number
  /**
   * Behaviour clock (sum of dtMs): movement, duets, quarrel avoidance and the makeUp window run
   * on it, so a 1-5 min window stays reachable by walking residents at any speed (in sim time,
   * speed 600 shrank it to 0.1-0.5 s real).
   */
  realMs: number
  nextDuetId: number
  duetLog: { type: DuetType; a: string; b: string; at: number }[]
  /** Read and changed only when `SimEnv.rules` is set (play mode). */
  home: Homestead
  /** Absent in spectator, demo and test villages: they behave as before. */
  story?: StoryState
  /** The first beast or human just joined: the others stand still until `realMs` reaches `until`. Never saved. */
  hush?: { id: string; until: number }
}

export interface SimEnv {
  phase: Phase
  speed: number
  walkRangeOf: (id: string) => readonly [number, number]
  profileOf: (species: string) => Profile
  nocturnalOf: (species: string) => boolean
  traitTable: TraitTable
  /** Play mode only. Without it the village never reads `home` nor draws extra rng. */
  rules?: EconomyRules
  /** Centre x of slot column `i` on screen; homestead acts need it. */
  slotX?: (i: number) => number
  stashX?: number
  /** With `rules` and a `story`: the relic table the village digs in. */
  relics?: readonly RelicDef[]
}

export type IconKind = NeedKey | 'heart' | 'anger' | 'sparkle' | 'leaf' | 'question'

export type SimEvent =
  | { kind: 'state'; id: string; state: ResidentState }
  | { kind: 'duetStart'; duet: Duet }
  | { kind: 'duetStep'; duet: Duet }
  | { kind: 'duetEnd'; duet: Duet }
  | { kind: 'icon'; id: string; icon: IconKind }
  | { kind: 'speak'; id: string; duet: Duet }
  | { kind: 'gain'; id: string; resource: Resource }
  | { kind: 'deliver'; id: string; load: 'acorn' | 'glint'; amount: number }
  | { kind: 'join'; id: string }
  | { kind: 'relic'; id: string; relic: string }

export const MAX_DUETS = 3
export const PAIR_COOLDOWN_MS = 60_000
export const AVOID_MS = 30_000
export const MAKEUP_WINDOW: [number, number] = [60_000, 300_000]
export const DUET_LOG_CAP = 200

const IDLE_AFTER_MS = 4000
const SPEAKING: readonly DuetType[] = ['greet', 'chat', 'groom', 'makeUp']
const RELIEF_ON_LEAVE: Partial<Record<ResidentState, Partial<Needs>>> = {
  forage: { hunger: 0.6 },
  sleep: { sleepy: 1 },
  walk: { bored: 0.1 },
}

export function createVillageState(residents: Resident[], seed: number): VillageState {
  const rng = mulberry32(seed ^ 0x5151)
  const minds: Record<string, Mind> = {}
  for (const r of residents) {
    const needs = initialNeeds(rng)
    const traits = assignTraits(rng)
    minds[r.id] = { needs, traits, iconShown: new Set() }
  }
  return {
    residents: residents.map((r) => ({ ...r, history: [...r.history] })),
    minds,
    relations: new RelationTable(),
    duets: [],
    lastDuetAt: {},
    avoidUntil: {},
    quarrelAt: {},
    met: new Set(),
    simMs: 0,
    realMs: 0,
    nextDuetId: 0,
    duetLog: [],
    home: emptyHome(seed, { acorn: 0, glint: 0, heart: 0 }),
  }
}

function cloneState(s: VillageState): VillageState {
  const minds: Record<string, Mind> = {}
  for (const [id, m] of Object.entries(s.minds)) {
    minds[id] = { needs: { ...m.needs }, traits: m.traits, iconShown: new Set(m.iconShown) }
  }
  return {
    residents: s.residents.map((r) => ({ ...r, history: [...r.history] })),
    minds,
    relations: s.relations.clone(),
    duets: [...s.duets],
    lastDuetAt: { ...s.lastDuetAt },
    avoidUntil: { ...s.avoidUntil },
    quarrelAt: { ...s.quarrelAt },
    met: new Set(s.met),
    simMs: s.simMs,
    realMs: s.realMs,
    nextDuetId: s.nextDuetId,
    duetLog: [...s.duetLog],
    // Homestead updates always build new objects, so sharing the reference is safe.
    home: s.home,
    ...(s.story ? { story: s.story } : {}),
    ...(s.hush ? { hush: s.hush } : {}),
  }
}

const isNocturnal = (m: Mind, species: string, env: SimEnv): boolean =>
  env.nocturnalOf(species) !== m.traits.includes('nightowl')

function needMods(m: Mind, noct: boolean, env: SimEnv): Partial<Record<NeedKey, number>> {
  const mods: Partial<Record<NeedKey, number>> = {
    hunger: traitMultiplier(m.traits, 'hungerRate', env.traitTable),
  }
  if (noct) {
    if (env.phase === 'day') mods.sleepy = 1.5
    else if (env.phase === 'night') mods.sleepy = 0.5
  }
  return mods
}

function withoutTarget(r: Resident): Resident {
  const out: Resident = { ...r }
  delete out.targetX
  delete out.targetId
  return out
}

export function toIdle(r: Resident): Resident {
  const out: Resident = { ...withoutTarget(r), state: 'idle', stateT: IDLE_AFTER_MS }
  delete out.duetId
  delete out.errand
  delete out.hidden
  return out
}

/** Out of the den: no longer hidden and no bed held. */
function leaveDen(r: Resident): Resident {
  const out: Resident = { ...r }
  delete out.errand
  delete out.hidden
  return out
}

/** Beds of the den at `at` still free: its stage minus residents walking to it or asleep in it. */
export function freeBeds(state: VillageState, at: SlotRef): number {
  return bedsLeft(state.home, state.residents, at)
}

/**
 * Petting gives one heart per resident every `heart.petEveryMs` of real time (`nowMs`, from the
 * app). Unknown, hidden or a bad time: `got: false` and the same state.
 */
export function pet(
  state: VillageState,
  id: string,
  nowMs: number,
  rules: EconomyRules,
): { state: VillageState; got: boolean } {
  const r = state.residents.find((x) => x.id === id)
  const last = state.home.pettedAt[id]
  // A stored time ahead of now (the clock went back) counts as past, or petting would lock up.
  const tooSoon = last !== undefined && last <= nowMs && nowMs - last < rules.heart.petEveryMs
  if (!r || r.hidden || !Number.isFinite(nowMs) || tooSoon) return { state, got: false }
  const home: Homestead = {
    ...state.home,
    inventory: gain(state.home.inventory, 'heart', 1),
    pettedAt: { ...state.home.pettedAt, [id]: nowMs },
  }
  return { state: { ...state, home }, got: true }
}

const faceToward = (from: number, to: number, keep: 'left' | 'right'): 'left' | 'right' =>
  to < from ? 'left' : to > from ? 'right' : keep

const NOT_CARRIERS: readonly ResidentState[] = ['duet', 'approach', 'sleep', ...HOME_BUSY]
const whole = (v: number): number => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)

/**
 * The return show: up to `rules.carry.max` free residents (array order) walk acorns and glints
 * from the nearest den (else the far end of their range) to `env.stashX`. Each carries one kind;
 * the amounts add up to the reward, except that a lone carrier with both kinds carries only the
 * acorns (the glints are not shown). Hearts are not carried. Nothing to carry or nobody free:
 * `state` itself. The inventory is not touched (`applyOffline` already filled it).
 */
export function startCarry(
  state: VillageState,
  reward: Reward,
  env: SimEnv,
  rules: EconomyRules,
): VillageState {
  const acorn = whole(reward.acorn)
  const glint = whole(reward.glint)
  const free = state.residents
    .filter((r) => !r.hidden && !NOT_CARRIERS.includes(r.state))
    .slice(0, rules.carry.max)
  const n = free.length
  if (n === 0 || acorn + glint === 0) return state
  // Glint carriers: all when there are no acorns, none when alone, else a share of at least one.
  const g =
    acorn === 0
      ? n
      : glint === 0 || n === 1
        ? 0
        : Math.min(n - 1, Math.max(1, Math.round((n * glint) / (acorn + glint))))
  const loads: { load: 'acorn' | 'glint'; amount: number }[] = []
  const split = (load: 'acorn' | 'glint', total: number, count: number): void => {
    const c = Math.min(count, total)
    const each = Math.floor(total / c)
    for (let k = 0; k < c; k++)
      loads.push({ load, amount: k === 0 ? total - each * (c - 1) : each })
  }
  if (n - g > 0) split('acorn', acorn, n - g)
  if (g > 0) split('glint', glint, g)

  const { stashX, slotX } = env
  const denXs = slotX
    ? state.home.artifacts.filter((a) => a.kind === 'den').map((a) => slotX(a.i))
    : []
  const startX = (r: Resident): number => {
    if (denXs.length > 0)
      return denXs.reduce((best, x) => (Math.abs(x - r.x) < Math.abs(best - r.x) ? x : best))
    const [lo, hi] = env.walkRangeOf(r.id)
    return stashX !== undefined && Math.abs(lo - stashX) > Math.abs(hi - stashX) ? lo : hi
  }
  const carried = new Map(free.slice(0, loads.length).map((r, k) => [r.id, loads[k]]))
  const residents = state.residents.map((r) => {
    const load = carried.get(r.id)
    if (!load) return r
    const x = startX(r)
    const out: Resident = {
      ...withoutTarget(r),
      state: 'carry',
      stateT: rules.carry.ms,
      x,
      facing: stashX === undefined ? r.facing : faceToward(x, stashX, r.facing),
      errand: { act: 'carry', ...load },
    }
    return out
  })
  return { ...state, residents }
}

/**
 * One pure simulation step. `dtMs` is real elapsed time: movement and duets run on it,
 * needs and relation decay run on dtMs * speed (see VillageState.realMs). Never mutates `input`.
 */
export function stepVillage(
  input: VillageState,
  dtMs: number,
  env: SimEnv,
  rng: () => number,
): { state: VillageState; events: SimEvent[] } {
  const s = cloneState(input)
  const duetEvents: SimEvent[] = []
  const stateEvents: SimEvent[] = []
  const iconEvents: SimEvent[] = []
  const homeEvents: SimEvent[] = []
  const rules = env.rules
  // Relic rolls use their own seeded draws, never `rng`, so the walk stays as it was.
  const findRelic = (i: number, peek: boolean): void => {
    if (!rules || !env.relics || !s.story) return
    const salt = Math.floor(s.simMs) * 31 + i * 2 + (peek ? 0 : 1)
    const chance = peek ? rules.relics.onPeek : rules.relics.onForage
    if (relicChance(s.home.seed, salt) >= chance) return
    const relic = pickRelic(s.home.seed, s.story, env.relics)
    if (relic === undefined) return
    s.story = addRelic(s.story, relic)
    homeEvents.push({ kind: 'relic', id: s.residents[i].id, relic })
  }
  const gainOne = (id: string, resource: Resource): void => {
    s.home = { ...s.home, inventory: gain(s.home.inventory, resource, 1) }
    homeEvents.push({ kind: 'gain', id, resource })
  }
  // Steps: 1 needs/clock, 2 duets, 3 free residents, 4 relief + state events, 5 need icons.
  const startStates = new Map(s.residents.map((r) => [r.id, r.state]))
  const index = new Map(s.residents.map((r, i) => [r.id, i]))
  const res = (id: string): Resident => s.residents[index.get(id)!]
  const put = (r: Resident): void => {
    s.residents[index.get(r.id)!] = r
  }

  // (1) needs, relation decay, clock
  const simDt = dtMs * env.speed
  for (const r of s.residents) {
    const m = s.minds[r.id]
    m.needs = advanceNeeds(m.needs, simDt, needMods(m, isNocturnal(m, r.species, env), env))
  }
  s.relations.decay(simDt)
  s.simMs += simDt
  s.realMs += dtMs
  if (rules) s.home = regenStock(s.home, simDt, rules)
  if (s.hush && s.realMs >= s.hush.until) delete s.hush

  // (2) duets
  const released = new Set<string>()
  const remaining: SimDuet[] = []
  for (const d of s.duets) {
    const prevStep = d.step
    const { duet, finished } = advanceDuet(d, dtMs)
    if (!finished) {
      for (let st = prevStep + 1; st <= duet.step; st++) {
        stepDuet(s, { ...duet, step: st }, env, duetEvents, res, put)
      }
      remaining.push(duet)
    } else {
      endDuet(s, duet, rules, duetEvents, iconEvents, released, res, put)
    }
  }
  s.duets = remaining

  // (3) free residents
  const ended = new Set<string>()
  const walkRangeOf = env.walkRangeOf
  for (let i = 0; i < s.residents.length; i++) {
    const before = s.residents[i]
    if (before.state === 'duet' || released.has(before.id)) continue
    if (isHushed(s, before)) {
      // Everything stays (place, state, time left, errand); only the head turns to the newcomer.
      const to = index.has(s.hush!.id) ? res(s.hush!.id).x : before.x
      s.residents[i] = { ...before, facing: faceToward(before.x, to, before.facing) }
      continue
    }
    const m = s.minds[before.id]
    const profile = env.profileOf(before.species)
    if (HOME_ACTS.includes(before.state)) {
      // carry is only a show (the reward is already in the inventory): it ends even without rules.
      if (before.state === 'carry') {
        const c = stepCarry(before, dtMs, env.stashX)
        s.residents[i] = c.done ? toIdle(c.r) : c.r
        const { load, amount } = before.errand ?? {}
        if (c.done && load && amount)
          homeEvents.push({ kind: 'deliver', id: before.id, load, amount })
        continue
      }
      if (!rules || !env.slotX) {
        s.residents[i] = toIdle(before)
        continue
      }
      const ctx = {
        home: s.home,
        rules,
        slotX: env.slotX,
        walkSpeed: profile.walkSpeed,
        walkRange: walkRangeOf(before.id),
      }
      const step = stepHomeAct(before, dtMs, ctx, rng)
      s.home = step.home
      s.residents[i] = step.next ?? toIdle(before)
      if (step.gained) {
        m.needs = relieve(m.needs, rules.relief[step.gained.act])
        homeEvents.push({ kind: 'gain', id: before.id, resource: step.gained.resource })
        if (step.gained.act === 'peek') findRelic(i, true)
      }
      continue
    }
    const noct = isNocturnal(m, before.species, env)
    const base =
      effectivePhase(env.phase, noct) === 'night' ? profile.weights.night : profile.weights.default
    const extra = rules && env.slotX ? homeWeights(s.home, rules) : undefined
    const ctx: AIContext = {
      phase: env.phase,
      walkRange: walkRangeOf(before.id),
      profile,
      weights: composeWeights(base, m.needs, m.traits, env.traitTable, extra),
      targetXOf: (id) => (index.has(id) ? res(id).x : undefined),
    }
    // A den sleeper whose den is gone or moved shows up again where it is, still asleep.
    const denAt = rules && before.errand?.act === 'sleep' ? before.errand.at : undefined
    const self = denAt && artifactAt(s.home, denAt)?.kind !== 'den' ? leaveDen(before) : before
    let cur = tick(self, dtMs, ctx, rng)
    // A state ended when the name changed or tick restarted it (stateT jumped above the countdown).
    if (cur.state !== before.state || cur.stateT > before.stateT - dtMs) ended.add(before.id)
    if (rules && self.errand && ended.has(before.id)) cur = leaveDen(cur)
    if (cur.state === 'approach' && before.state !== 'approach') {
      const target = findTarget(s, cur, rng)
      cur = target === undefined ? toIdle(cur) : { ...cur, targetId: target }
    }
    if (cur.state === 'errand' && before.state !== 'errand') {
      const act = cur.errand?.act
      const at =
        rules && env.slotX && (act === 'gather' || act === 'peek')
          ? pickSlot(s.home, act, cur, env.slotX)
          : undefined
      cur =
        rules && act && at ? { ...cur, errand: { act, at }, stateT: rules.errandMs } : toIdle(cur)
    }
    s.residents[i] = cur
    // A new sleep claims a free bed at once and walks there; without one it sleeps in place.
    if (rules && env.slotX && cur.state === 'sleep' && ended.has(cur.id)) {
      const at = pickDen(s.home, s.residents, cur.x, env.slotX)
      if (at) {
        cur = { ...cur, state: 'errand', errand: { act: 'sleep', at }, stateT: rules.errandMs }
        s.residents[i] = cur
      }
    }
    if (cur.state === 'approach' && cur.stateT <= 0 && cur.targetId !== undefined) {
      const b = res(cur.targetId)
      if (inReach(cur.x, b.x)) {
        if (
          !s.hush &&
          s.duets.length < MAX_DUETS &&
          b.state !== 'duet' &&
          b.state !== 'sleep' &&
          !HOME_BUSY.includes(b.state)
        ) {
          beginDuet(s, cur, b, env, rng, duetEvents, put)
        } else {
          s.residents[i] = toIdle(cur)
        }
      }
    }
  }

  // Resize safety: anyone in a duet stays inside their walk range.
  for (const r of s.residents) {
    if (r.state !== 'duet') continue
    const x = clampX(r.x, walkRangeOf(r.id))
    if (x !== r.x) put({ ...r, x })
  }

  // (4) relief for states that ended (also when they rolled into themselves), then state events
  for (const [i, r] of s.residents.entries()) {
    const was = startStates.get(r.id)!
    const changed = was !== r.state
    const relief = RELIEF_ON_LEAVE[was]
    if (relief && (changed || ended.has(r.id))) {
      s.minds[r.id].needs = relieve(s.minds[r.id].needs, relief)
      if (was === 'forage' && rules && rng() < rules.forageAcornChance) gainOne(r.id, 'acorn')
      if (was === 'forage') findRelic(i, false)
    }
    if (changed) stateEvents.push({ kind: 'state', id: r.id, state: r.state })
    if (changed && r.state === 'forage') iconEvents.push({ kind: 'icon', id: r.id, icon: 'leaf' })
  }

  // (5) need icons. No balloons for anyone during the hush (step 1 ended an expired one);
  // iconShown is left alone, so a need still high afterwards shows then.
  if (!s.hush) {
    for (const r of s.residents) {
      const m = s.minds[r.id]
      const { fire, shown } = needIcons(m.needs, m.iconShown)
      m.iconShown = shown
      for (const icon of fire) iconEvents.push({ kind: 'icon', id: r.id, icon })
    }
  }

  const events = [...duetEvents, ...stateEvents, ...homeEvents, ...iconEvents]
  // The hush is quiet: no icon or speech balloon. A found relic stays an event (it is saved).
  if (s.hush)
    return { state: s, events: events.filter((e) => e.kind !== 'icon' && e.kind !== 'speak') }
  return { state: s, events }
}

function findTarget(s: VillageState, self: Resident, rng: () => number): string | undefined {
  const asCandidate = (r: Resident): Candidate => ({
    id: r.id,
    lane: r.lane,
    x: r.x,
    state: r.state,
  })
  const others = s.residents.filter((r) => r.id !== self.id).map(asCandidate)
  const blocked = (id: string): boolean => {
    const key = pairKey(self.id, id)
    if ((s.avoidUntil[key] ?? -Infinity) > s.realMs) return true
    // Fast speeds shrink the sim-time cooldown: keep a quarrelled pair apart until makeUp can open.
    if (s.realMs - (s.quarrelAt[key] ?? -Infinity) < MAKEUP_WINDOW[0]) return true
    const last = s.lastDuetAt[key]
    return last !== undefined && last + PAIR_COOLDOWN_MS > s.simMs
  }
  return pickTarget(asCandidate(self), others, (id) => s.relations.get(self.id, id), blocked, rng)
}

function beginDuet(
  s: VillageState,
  approacher: Resident,
  target: Resident,
  env: SimEnv,
  rng: () => number,
  events: SimEvent[],
  put: (r: Resident) => void,
): void {
  const key = pairKey(approacher.id, target.id)
  const quarrelAgo = s.quarrelAt[key] === undefined ? undefined : s.realMs - s.quarrelAt[key]
  const ctx: DuetCtx = {
    band: s.relations.band(approacher.id, target.id),
    firstMeeting: !s.met.has(key),
    quarrelWindow:
      quarrelAgo !== undefined && quarrelAgo >= MAKEUP_WINDOW[0] && quarrelAgo <= MAKEUP_WINDOW[1],
    table: env.traitTable,
  }
  const { rules, slotX } = env
  if (rules && slotX) {
    ctx.bench = s.home.artifacts.some((x) => x.kind === 'bench' && x.lane === approacher.lane)
    ctx.benchSit = rules.benchSit
  }
  let a = approacher
  let b = target
  const type = chooseDuetType(s.minds[a.id], s.minds[b.id], ctx, rng)
  if (type === 'share' && s.minds[b.id].needs.hunger < s.minds[a.id].needs.hunger) {
    ;[a, b] = [b, a]
  }
  const duet: SimDuet = {
    ...startDuet(`duet-${s.nextDuetId++}`, type, a.id, b.id, rng),
    firstMeeting: ctx.firstMeeting,
  }
  // sitTogether that starts by a bench on the lane sits on it, side by side.
  const bx =
    type === 'sitTogether' && rules && slotX
      ? benchX(s.home, approacher.lane, (a.x + b.x) / 2, slotX)
      : undefined
  const seat = (r: Resident, other: Resident): Resident => ({
    ...withoutTarget(r),
    state: 'duet',
    duetId: duet.id,
    stateT: duet.durationMs,
    facing: faceToward(r.x, other.x, r.facing),
    ...(bx === undefined ? {} : { x: bx }),
  })
  put(seat(a, b))
  put(seat(b, a))
  s.duets.push(duet)
  s.met.add(key)
  events.push({ kind: 'duetStart', duet })
  if (SPEAKING.includes(type)) events.push({ kind: 'speak', id: a.id, duet })
}

function stepDuet(
  s: VillageState,
  duet: Duet,
  env: SimEnv,
  events: SimEvent[],
  res: (id: string) => Resident,
  put: (r: Resident) => void,
): void {
  events.push({ kind: 'duetStep', duet })
  if (SPEAKING.includes(duet.type)) {
    events.push({ kind: 'speak', id: duet.step % 2 === 0 ? duet.a : duet.b, duet })
  }
  if (duet.type !== 'chase') return
  const a = res(duet.a)
  const b = res(duet.b)
  // a runs one offset in the step direction; b takes a's old spot and so trails a.
  const sign = duet.step % 2 === 0 ? -1 : 1
  const rangeB = env.walkRangeOf(b.id)
  const ax = clampX(a.x + sign * CHASE_OFFSET, env.walkRangeOf(a.id))
  let bx = clampX(a.x, rangeB)
  // Never let b reach or pass a (a is pinned at an edge): fall back behind a.
  if (sign * (ax - bx) <= 0) bx = clampX(ax - sign * CHASE_OFFSET, rangeB)
  put({ ...a, x: ax, facing: faceToward(a.x, ax, a.facing) })
  put({ ...b, x: bx, facing: faceToward(b.x, bx, b.facing) })
}

function endDuet(
  s: VillageState,
  duet: SimDuet,
  rules: EconomyRules | undefined,
  events: SimEvent[],
  icons: SimEvent[],
  released: Set<string>,
  res: (id: string) => Resident,
  put: (r: Resident) => void,
): void {
  const key = pairKey(duet.a, duet.b)
  const ma = s.minds[duet.a]
  const mb = s.minds[duet.b]
  const outcome = DUET_RULES[duet.type].outcome(ma, mb)
  // `met` is filled when a duet starts, so the duet carries whether the pair was new then.
  const firstMeeting = duet.firstMeeting === true
  const rel = s.relations.add(duet.a, duet.b, outcome.relation)
  ma.needs = relieve(ma.needs, outcome.a)
  mb.needs = relieve(mb.needs, outcome.b)

  const both = [duet.a, duet.b]
  const shown: [string[], IconKind | undefined] = (() => {
    switch (duet.type) {
      case 'greet':
        return [both, firstMeeting ? 'question' : undefined]
      case 'sitTogether': {
        const band = bandOf(rel)
        return [both, band === 'friend' || band === 'bestie' ? 'heart' : undefined]
      }
      case 'chase':
      case 'makeUp':
        return [both, 'heart']
      case 'share':
        return [[duet.b], 'leaf']
      case 'groom':
        return [both, 'sparkle']
      case 'quarrel':
        return [both, 'anger']
      default:
        return [both, undefined]
    }
  })()
  if (shown[1] !== undefined)
    for (const id of shown[0]) icons.push({ kind: 'icon', id, icon: shown[1] })

  for (const id of both) {
    put(toIdle(res(id)))
    released.add(id)
  }
  s.lastDuetAt[key] = s.simMs
  if (duet.type === 'quarrel') {
    s.avoidUntil[key] = s.realMs + AVOID_MS
    s.quarrelAt[key] = s.realMs
  } else if (duet.type === 'makeUp') {
    delete s.quarrelAt[key]
  }
  if (rules && duet.type !== 'quarrel') {
    const home = duetHeart(s.home, key, s.simMs, rules)
    if (home) {
      s.home = home
      events.push({ kind: 'gain', id: duet.a, resource: 'heart' })
    }
  }
  s.duetLog.push({ type: duet.type, a: duet.a, b: duet.b, at: s.simMs })
  if (s.duetLog.length > DUET_LOG_CAP) s.duetLog.splice(0, s.duetLog.length - DUET_LOG_CAP)
  events.push({ kind: 'duetEnd', duet })
}
