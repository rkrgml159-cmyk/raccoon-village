import { MAX_CHARS, isEmoji } from '../speech/Thoughts'

export type RelicFrom = 'fixed' | 'dig'
export interface RelicDef {
  id: string
  from: RelicFrom
  weight: number
}

export const FIXED_RELICS = ['rusty-spoon', 'calendar', 'translator'] as const
export const RELIC_COUNT = 17

export function validateRelics(data: unknown): RelicDef[] {
  const fail = (m: string): never => {
    throw new Error(`relics: ${m}`)
  }
  if (!Array.isArray(data) || data.length !== RELIC_COUNT) {
    return fail(`must be an array of ${RELIC_COUNT}`)
  }
  const seen = new Set<string>()
  const fixed: string[] = []
  for (const [i, raw] of (data as unknown[]).entries()) {
    const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
    if (typeof r.id !== 'string' || !/^[a-z][a-z-]*$/.test(r.id)) return fail(`entry ${i} bad id`)
    if (seen.has(r.id)) return fail(`duplicate id ${r.id}`)
    seen.add(r.id)
    if (r.from === 'fixed') {
      fixed.push(r.id)
      if (r.weight !== 0) return fail(`${r.id} fixed weight must be 0`)
    } else if (r.from === 'dig') {
      if (typeof r.weight !== 'number' || !Number.isFinite(r.weight) || r.weight <= 0) {
        return fail(`${r.id} dig weight must be a positive number`)
      }
    } else return fail(`${r.id} from must be fixed or dig`)
  }
  if (fixed.join() !== FIXED_RELICS.join()) {
    return fail(`fixed relics must be ${FIXED_RELICS.join(', ')} in order`)
  }
  return data as RelicDef[]
}

export type LineProblem = 'empty' | 'long' | 'digit' | 'emoji' | 'forbidden'

export function lineProblem(
  line: string,
  forbidden: readonly string[],
  max = MAX_CHARS,
): LineProblem | undefined {
  const chars = [...line]
  if (chars.length === 0) return 'empty'
  if (chars.length > max) return 'long'
  if (/[0-9]/.test(line)) return 'digit'
  if (chars.some((c) => isEmoji(c.codePointAt(0) ?? 0))) return 'emoji'
  if (forbidden.some((w) => line.includes(w))) return 'forbidden'
  return undefined
}

export interface RelicText {
  name: string
  belief: string
  trace: string
}

const LINES = ['name', 'belief', 'trace'] as const

export function validateRelicText(
  data: unknown,
  ids: readonly string[],
  forbidden: readonly string[],
): Record<string, RelicText> {
  const fail = (id: string, m: string): never => {
    throw new Error(`relic text ${id}: ${m}`)
  }
  const d = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>
  for (const id of ids) if (!(id in d)) fail(id, 'missing')
  for (const id of Object.keys(d)) if (!ids.includes(id)) fail(id, 'unknown id')
  for (const id of ids) {
    const t = d[id] as Record<string, unknown> | null
    for (const k of LINES) {
      const v = t?.[k]
      if (typeof v !== 'string') fail(id, `${k} must be a string`)
      const p = lineProblem(v as string, forbidden)
      if (p) fail(id, `${k} is ${p}`)
    }
  }
  return d as unknown as Record<string, RelicText>
}

export interface StoryText {
  chapters: [string, string, string, string, string]
}

export function validateStoryText(data: unknown, forbidden: readonly string[]): StoryText {
  const fail = (m: string): never => {
    throw new Error(`story text: ${m}`)
  }
  const c = (data as { chapters?: unknown } | null)?.chapters
  if (!Array.isArray(c) || c.length !== 5) return fail('chapters must be 5 strings')
  for (const line of c) {
    if (typeof line !== 'string') return fail('chapter name must be a string')
    const p = lineProblem(line, forbidden)
    if (p) return fail(`"${line}" is ${p}`)
  }
  return data as StoryText
}
