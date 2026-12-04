import type { Inventory } from '../economy/Inventory'
import { artifactAt, type Artifact, type SkinSet, type SkinSlot } from '../homestead/Homestead'
import { validSlot, type SlotRef } from '../homestead/Slots'
import { TRAITS, type Trait } from '../mind/Traits'
import type { Needs } from '../mind/Needs'
import { createResident } from '../resident/Resident'
import { RelationTable, pairKey } from '../social/Relations'
import type { Chapter, StoryState } from '../story/Story'
import type { Season } from '../time/DateContext'
import { toIdle, type VillageState } from '../village/Simulation'

export const SAVE_VERSION = 1
/** A saved text longer than this is not read (it is user-editable storage). */
export const MAX_RAW = 1_000_000
/** Residents kept from a save; the rest are dropped (the game never has more than a dozen). */
export const MAX_SAVED_RESIDENTS = 64

export interface VillageSnapshot {
  v: 1
  seed: number
  /** Real time (epoch ms) of the save. NaN when the stored value was unusable. */
  savedAt: number
  simMs: number
  joins: number
  inventory: Inventory
  unlockedSkins: string[]
  artifacts: {
    kind: string
    lane: 0 | 1 | 2
    i: number
    stage?: number
    stock?: number
    spent: number
  }[]
  residents: {
    id: string
    species: string
    variant: string
    scale: number
    lane: 0 | 1 | 2
    /** Position inside the visible range, 0..1, whichever way the screen faces. */
    u: number
    traits: [Trait, Trait]
    needs: Needs
    skins: SkinSet
    /** Real time of the last petting. */
    pettedAt?: number
  }[]
  /** pairKey, value */
  relations: [string, number][]
  met: string[]
  /**
   * pairKey, sim ms since that pair last earned a duet heart. Sim time carries over a reload
   * (`simMs`), so the age is enough; time away is added on load by `applyOffline`.
   */
  heartAge: [string, number][]
  /** Absent in saves made before stories (M2c); the village fills it in on load. */
  story?: StoryState
}

/** The ids this build knows; anything else in a save is dropped. */
export interface SaveCatalog {
  species: readonly string[]
  skins: readonly string[]
  kinds: readonly string[]
  /** species id -> its variant ids */
  variants: Readonly<Record<string, readonly string[]>>
  relics: readonly string[]
}

const SKIN_SLOTS: readonly SkinSlot[] = ['head', 'hand', 'neck', 'back']
const NEED_KEYS: readonly (keyof Needs)[] = ['hunger', 'sleepy', 'bored', 'lonely']
const RESOURCES: readonly (keyof Inventory)[] = ['acorn', 'glint', 'heart']
const FORBIDDEN_IDS: readonly string[] = ['__proto__', 'constructor', 'prototype']
const MAX_DEN_STAGE = 3
const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter']
/** A saved resident's size is kept inside these bounds (a save is user-editable storage). */
export const MIN_SCALE = 0.25
export const MAX_SCALE = 4
/** Largest saved building stock. SaveCatalog carries no economy rules, so this is a flat ceiling. */
export const MAX_STOCK = 99

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

function toU(x: number, [lo, hi]: readonly [number, number]): number {
  const u = (x - lo) / (hi - lo)
  return Number.isFinite(u) ? clamp01(u) : 0
}

export function toSnapshot(
  state: VillageState,
  visible: readonly [number, number],
  savedAt: number,
): VillageSnapshot {
  const { home } = state
  return {
    v: SAVE_VERSION,
    seed: home.seed,
    savedAt,
    simMs: state.simMs,
    joins: home.joins,
    inventory: { ...home.inventory },
    unlockedSkins: [...home.unlockedSkins],
    artifacts: home.artifacts.map((a) => ({
      kind: a.kind,
      lane: a.lane,
      i: a.i,
      ...(a.stage === undefined ? {} : { stage: a.stage }),
      ...(a.stock === undefined ? {} : { stock: a.stock }),
      spent: a.spent,
    })),
    residents: state.residents.map((r) => {
      const mind = state.minds[r.id]
      const skins: SkinSet = {}
      for (const slot of SKIN_SLOTS) {
        const id = home.skins[r.id]?.[slot]
        if (id !== undefined) skins[slot] = id
      }
      const pettedAt = home.pettedAt[r.id]
      return {
        id: r.id,
        species: r.species,
        variant: r.variant,
        scale: r.scale,
        lane: r.lane,
        u: toU(r.x, visible),
        traits: [mind.traits[0], mind.traits[1]],
        needs: { ...mind.needs },
        skins,
        ...(pettedAt === undefined ? {} : { pettedAt }),
      }
    }),
    relations: Object.entries(state.relations.snapshot()),
    met: [...state.met],
    heartAge: Object.entries(home.heartAt).map(([key, at]) => [key, Math.max(0, state.simMs - at)]),
    ...(state.story ? { story: copyStory(state.story) } : {}),
  }
}

const copyStory = (s: StoryState): StoryState => ({
  ...s,
  relics: [...s.relics],
  firsts: { ...s.firsts },
})

/** Rebuilds a village from a checked snapshot. Everyone starts idle; duets and grudges are not kept. */
export function fromSnapshot(
  snap: VillageSnapshot,
  visible: readonly [number, number],
): VillageState {
  const [lo, hi] = visible
  const minds: VillageState['minds'] = {}
  const skins: Record<string, SkinSet> = {}
  const pettedAt: Record<string, number> = {}
  const residents = snap.residents.map((r) => {
    minds[r.id] = {
      needs: { ...r.needs },
      traits: [r.traits[0], r.traits[1]],
      iconShown: new Set(),
    }
    if (Object.keys(r.skins).length > 0) skins[r.id] = { ...r.skins }
    if (r.pettedAt !== undefined) pettedAt[r.id] = r.pettedAt
    return createResident(r.id, lo + r.u * (hi - lo), {
      species: r.species,
      variant: r.variant,
      scale: r.scale,
      lane: r.lane,
    })
  })
  const relations = new RelationTable()
  for (const [key, value] of snap.relations) {
    const [a, b] = key.split('|')
    relations.add(a, b, value)
  }
  return {
    residents,
    minds,
    relations,
    duets: [],
    lastDuetAt: {},
    avoidUntil: {},
    quarrelAt: {},
    met: new Set(snap.met),
    simMs: snap.simMs,
    realMs: 0,
    nextDuetId: 0,
    duetLog: [],
    home: {
      seed: snap.seed,
      joins: snap.joins,
      inventory: { ...snap.inventory },
      artifacts: snap.artifacts.map((a) => ({ ...a }) as Artifact),
      unlockedSkins: [...snap.unlockedSkins],
      skins,
      pettedAt,
      heartAt: Object.fromEntries(snap.heartAge.map(([key, age]) => [key, snap.simMs - age])),
    },
    ...(snap.story ? { story: copyStory(snap.story) } : {}),
  }
}

/**
 * A newer save of the village `cur` shows, put on `cur` without moving anyone: the saved home,
 * relations, met and needs and sizes of residents, plus residents the save added. Pair-heart
 * cooldowns are the save's: every writer loads the newest save before it writes, so the save holds
 * every heart ever saved, and `cur`'s own entries may be stale (a frozen background tab). Residents
 * bound for or asleep in a building the save no longer has at that slot go idle. Null when the
 * save is another village (seed, or `cur.residents` not its first ones). The story is the save's
 * too, and none when the save has none (the caller derives it again, as on load).
 */
export function followSnapshot(
  cur: VillageState,
  snap: VillageSnapshot,
  visible: readonly [number, number],
): VillageState | null {
  if (snap.seed !== cur.home.seed || snap.residents.length < cur.residents.length) return null
  const same = cur.residents.every((r, i) => {
    const s = snap.residents[i]
    return s.id === r.id && s.species === r.species && s.variant === r.variant && s.lane === r.lane
  })
  if (!same) return null
  const loaded = fromSnapshot(snap, visible)
  // Ages are durations, so they sit on `cur`'s clock as well.
  const heartAt = Object.fromEntries(snap.heartAge.map(([key, age]) => [key, cur.simMs - age]))
  const home = { ...loaded.home, heartAt }
  const stillThere = (at: SlotRef): boolean =>
    artifactAt(home, at)?.kind === artifactAt(cur.home, at)?.kind
  // Where and what a resident is doing stay; needs and size are the saved ones.
  const kept = cur.residents.map((r, i) => {
    const sized = { ...r, scale: loaded.residents[i].scale }
    return r.errand?.at && !stillThere(r.errand.at) ? toIdle(sized) : sized
  })
  const added = loaded.residents.slice(cur.residents.length)
  const minds = { ...cur.minds }
  for (const r of kept) minds[r.id] = { ...cur.minds[r.id], needs: loaded.minds[r.id].needs }
  for (const r of added) minds[r.id] = loaded.minds[r.id]
  const next: VillageState = {
    ...cur,
    residents: [...kept, ...added],
    minds,
    relations: loaded.relations,
    met: loaded.met,
    home,
  }
  // The save's story or none: ours may be stale like the hearts above.
  if (loaded.story) next.story = loaded.story
  else delete next.story
  // The hush is not saved, so it does not follow either (spec 9).
  delete next.hush
  return next
}

/** Old saves end up here. Only v 1 exists; anything else is not understood. */
export function migrate(obj: unknown): unknown | null {
  return isRecord(obj) && own(obj, 'v') === 1 ? obj : null
}

// --- parsing: the stored text is user-editable, so nothing in it is trusted ---

type Rec = Record<string, unknown>
const isRecord = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
/** Own property only: a parsed `__proto__` or an inherited name never answers for a field. */
const own = (o: Rec, key: string): unknown => (Object.hasOwn(o, key) ? o[key] : undefined)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isCount = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const isLane = (v: unknown): v is 0 | 1 | 2 => v === 0 || v === 1 || v === 2
const isName = (v: unknown): v is string => typeof v === 'string' && v !== ''

function parseInventory(v: unknown): Inventory | null {
  if (!isRecord(v)) return null
  const out: Inventory = { acorn: 0, glint: 0, heart: 0 }
  for (const k of RESOURCES) {
    const n = own(v, k)
    if (!isCount(n)) return null
    out[k] = n
  }
  return out
}

function parseNeeds(v: unknown): Needs | null {
  if (!isRecord(v)) return null
  const out: Needs = { hunger: 0, sleepy: 0, bored: 0, lonely: 0 }
  for (const k of NEED_KEYS) {
    const n = own(v, k)
    if (!isNum(n)) return null
    out[k] = clamp01(n)
  }
  return out
}

function parseResident(
  v: unknown,
  catalog: SaveCatalog,
  species: ReadonlySet<string>,
  skinIds: ReadonlySet<string>,
): VillageSnapshot['residents'][number] | null {
  if (!isRecord(v)) return null
  const id = own(v, 'id')
  const kind = own(v, 'species')
  const variant = own(v, 'variant')
  const scale = own(v, 'scale')
  const lane = own(v, 'lane')
  const u = own(v, 'u')
  const traits = own(v, 'traits')
  const needs = parseNeeds(own(v, 'needs'))
  if (!isName(id) || id.includes('|') || FORBIDDEN_IDS.includes(id)) return null
  if (!isName(kind) || !species.has(kind) || typeof variant !== 'string') return null
  if (!Object.hasOwn(catalog.variants, kind) || !catalog.variants[kind].includes(variant))
    return null
  if (!isNum(scale) || scale <= 0 || !isLane(lane) || !isNum(u) || !needs) return null
  if (!Array.isArray(traits) || traits.length !== 2) return null
  const [t0, t1] = traits as unknown[]
  const known = (t: unknown): t is Trait => TRAITS.includes(t as Trait)
  if (!known(t0) || !known(t1)) return null

  const skins: SkinSet = {}
  const rawSkins = own(v, 'skins')
  if (isRecord(rawSkins)) {
    for (const slot of SKIN_SLOTS) {
      const s = own(rawSkins, slot)
      if (typeof s === 'string' && skinIds.has(s)) skins[slot] = s
    }
  }
  const pettedAt = own(v, 'pettedAt')
  return {
    id,
    species: kind,
    variant,
    scale: Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale)),
    lane,
    u: clamp01(u),
    traits: [t0, t1],
    needs,
    skins,
    ...(isNum(pettedAt) ? { pettedAt } : {}),
  }
}

function parseArtifact(
  v: unknown,
  kinds: ReadonlySet<string>,
): VillageSnapshot['artifacts'][number] | null {
  if (!isRecord(v)) return null
  const kind = own(v, 'kind')
  const lane = own(v, 'lane')
  const i = own(v, 'i')
  const spent = own(v, 'spent')
  const stage = own(v, 'stage')
  const stock = own(v, 'stock')
  if (typeof kind !== 'string' || !kinds.has(kind) || !isCount(spent)) return null
  if (!isLane(lane) || typeof i !== 'number' || !validSlot({ lane, i })) return null
  if (stock !== undefined && !(isNum(stock) && stock >= 0)) return null
  const out: VillageSnapshot['artifacts'][number] = { kind, lane, i, spent }
  if (kind === 'den') {
    if (!isCount(stage) || stage < 1 || stage > MAX_DEN_STAGE) return null
    out.stage = stage
  }
  if (stock !== undefined) out.stock = Math.min(MAX_STOCK, stock)
  return out
}

/** Names from a list, each once, only those in `known`. */
function knownNames(v: unknown, known: ReadonlySet<string>): string[] {
  const out = new Set<string>()
  if (Array.isArray(v)) for (const x of v) if (typeof x === 'string' && known.has(x)) out.add(x)
  return [...out]
}

/**
 * A saved story, or undefined when any field is out of shape (the village derives it again).
 * Relics keep known ids once each, in order; `unseen` never exceeds them.
 */
export function parseStory(v: unknown, relics: ReadonlySet<string>): StoryState | undefined {
  if (!isRecord(v)) return undefined
  const chapter = own(v, 'chapter')
  const peak = own(v, 'peak')
  const unseen = own(v, 'unseen')
  const firsts = own(v, 'firsts')
  const ch2At = own(v, 'ch2At')
  const ch2Season = own(v, 'ch2Season')
  if (!isCount(chapter) || chapter > 4 || !isCount(peak) || !isCount(unseen)) return undefined
  if (!isRecord(firsts)) return undefined
  const beast = own(firsts, 'beast')
  const human = own(firsts, 'human')
  if (typeof beast !== 'boolean' || typeof human !== 'boolean') return undefined
  if (ch2At !== undefined && !(isNum(ch2At) && ch2At >= 0)) return undefined
  if (ch2Season !== undefined && !SEASONS.includes(ch2Season as Season)) return undefined
  if (chapter === 2 && (ch2At === undefined || ch2Season === undefined)) return undefined
  const found = knownNames(own(v, 'relics'), relics)
  return {
    chapter: chapter as Chapter,
    relics: found,
    ...(ch2At === undefined ? {} : { ch2At }),
    ...(ch2Season === undefined ? {} : { ch2Season: ch2Season as Season }),
    peak,
    firsts: { beast, human },
    unseen: Math.min(unseen, found.length),
  }
}

/** `a|b` with both ids alive and in pairKey order. */
function livePair(key: unknown, ids: ReadonlySet<string>): key is string {
  if (typeof key !== 'string') return false
  const parts = key.split('|')
  return (
    parts.length === 2 &&
    ids.has(parts[0]) &&
    ids.has(parts[1]) &&
    pairKey(parts[0], parts[1]) === key &&
    parts[0] !== parts[1]
  )
}

/**
 * Checks a stored text against the shape and ranges of a v1 save. Returns null when the village
 * cannot be told apart from garbage; otherwise returns what is usable and drops the rest
 * (unknown species, skins and kinds, bad buildings, links to residents that are gone).
 * `savedAt` alone may be bad: the village lives on with `savedAt` NaN (no idle reward).
 */
export function parseSnapshot(raw: string, catalog: SaveCatalog): VillageSnapshot | null {
  if (typeof raw !== 'string' || raw.length > MAX_RAW) return null
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return null
  }
  const obj = migrate(json)
  if (!isRecord(obj)) return null

  const seed = own(obj, 'seed')
  const joins = own(obj, 'joins')
  const simMs = own(obj, 'simMs')
  const savedAt = own(obj, 'savedAt')
  const inventory = parseInventory(own(obj, 'inventory'))
  const rawResidents = own(obj, 'residents')
  const rawArtifacts = own(obj, 'artifacts')
  const rawSkins = own(obj, 'unlockedSkins')
  const rawRelations = own(obj, 'relations')
  const rawMet = own(obj, 'met')
  if (typeof seed !== 'number' || !Number.isSafeInteger(seed) || !isCount(joins)) return null
  if (!isNum(simMs) || simMs < 0 || !inventory) return null
  if (![rawResidents, rawArtifacts, rawSkins, rawRelations, rawMet].every(Array.isArray))
    return null

  const skinIds = new Set(catalog.skins)
  const residents: VillageSnapshot['residents'] = []
  const ids = new Set<string>()
  const speciesIds = new Set(catalog.species)
  for (const entry of rawResidents as unknown[]) {
    const r = parseResident(entry, catalog, speciesIds, skinIds)
    if (!r || ids.has(r.id)) continue
    if (residents.length >= MAX_SAVED_RESIDENTS) break
    ids.add(r.id)
    residents.push(r)
  }
  if (residents.length === 0) return null

  const kinds = new Set(catalog.kinds)
  const taken = new Set<string>()
  const artifacts: VillageSnapshot['artifacts'] = []
  for (const entry of rawArtifacts as unknown[]) {
    const a = parseArtifact(entry, kinds)
    const slot = a && `${a.lane}:${a.i}`
    if (!a || taken.has(slot!)) continue
    taken.add(slot!)
    artifacts.push(a)
  }

  const relations: [string, number][] = []
  const related = new Set<string>()
  for (const entry of rawRelations as unknown[]) {
    if (!Array.isArray(entry) || entry.length !== 2) continue
    const [key, value] = entry as [unknown, unknown]
    if (!livePair(key, ids) || !isNum(value) || related.has(key)) continue
    related.add(key)
    relations.push([key, Math.min(1, Math.max(-1, value))])
  }
  const heartAge: [string, number][] = []
  const rawAges = own(obj, 'heartAge')
  const aged = new Set<string>()
  if (Array.isArray(rawAges))
    for (const entry of rawAges as unknown[]) {
      if (!Array.isArray(entry) || entry.length !== 2) continue
      const [key, age] = entry as [unknown, unknown]
      if (!livePair(key, ids) || !isNum(age) || age < 0 || aged.has(key)) continue
      aged.add(key)
      heartAge.push([key, age])
    }
  const met = (rawMet as unknown[]).filter((k): k is string => livePair(k, ids))
  const story = parseStory(own(obj, 'story'), new Set(catalog.relics))

  return {
    v: SAVE_VERSION,
    seed,
    savedAt: isNum(savedAt) ? savedAt : NaN,
    simMs,
    joins,
    inventory,
    unlockedSkins: knownNames(rawSkins, skinIds),
    artifacts,
    residents,
    relations,
    met: [...new Set(met)],
    heartAge,
    ...(story ? { story } : {}),
  }
}
