import { mulberry32 } from '../rng'
import { lineProblem } from '../story/RelicData'

export const SUBTITLE_TYPES = ['greet', 'chat', 'groom', 'makeUp'] as const
export type SubtitleType = (typeof SUBTITLE_TYPES)[number]

/** One back-and-forth: what a says, what b answers. */
export type Exchange = readonly [a: string, b: string]

export type SubtitlesData = { readonly [K in SubtitleType]: readonly Exchange[] }

export const SUBTITLE_MAX_CHARS = 14
export const MIN_EXCHANGES = 8

export function validateSubtitles(data: unknown, forbidden: readonly string[]): SubtitlesData {
  const fail = (m: string): never => {
    throw new Error(`subtitles: ${m}`)
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return fail('must be an object')
  }
  const d = data as Record<string, unknown>
  const seen = new Set<string>()
  const out: Record<string, readonly Exchange[]> = {}
  for (const type of SUBTITLE_TYPES) {
    const list = d[type]
    if (list === undefined) return fail(`missing ${type}`)
    if (!Array.isArray(list)) return fail(`${type} must be an array`)
    if (list.length < MIN_EXCHANGES) return fail(`${type} needs >= ${MIN_EXCHANGES} exchanges`)
    for (const [i, pair] of (list as unknown[]).entries()) {
      if (!Array.isArray(pair) || pair.length !== 2 || pair.some((s) => typeof s !== 'string')) {
        return fail(`${type}[${i}] must be two strings`)
      }
      for (const [j, line] of (pair as string[]).entries()) {
        const where = `${type}[${i}].${j === 0 ? 'a' : 'b'}`
        const p = lineProblem(line, forbidden, SUBTITLE_MAX_CHARS)
        if (p) return fail(`${where} ${p}`)
        if (seen.has(line)) return fail(`duplicate line (${where})`)
        seen.add(line)
      }
    }
    out[type] = list as Exchange[]
  }
  return out as SubtitlesData
}

function fnv1a(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

const seedOf = (id: string, salt: number): number => (fnv1a(id) ^ Math.imul(salt, 0x9e3779b1)) >>> 0

/**
 * Picks the subtitle for one step of a duet, or undefined. Deterministic in
 * (id, a, b, type, step, chance); takes no rng so the simulation's stream is untouched.
 * The pair is part of the key because duet ids restart at zero on every load: on the id alone,
 * the first conversations after a reload would follow the same hit-or-miss pattern in every village.
 */
export function subtitleFor(
  data: SubtitlesData,
  duet: { id: string; type: string; step: number; a: string; b: string },
  chance: number,
): string | undefined {
  const type = (SUBTITLE_TYPES as readonly string[]).includes(duet.type)
    ? (duet.type as SubtitleType)
    : undefined
  if (type === undefined) return undefined
  const key = `${duet.id}|${duet.a}|${duet.b}`
  if (!(mulberry32(seedOf(key, duet.step))() < chance)) return undefined
  const list = data[type]
  const k = Math.floor(mulberry32(seedOf(key, 1000 + Math.floor(duet.step / 2)))() * list.length)
  return list[k][duet.step % 2]
}
