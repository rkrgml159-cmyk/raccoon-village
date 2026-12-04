import type { FrameBuffer } from './Compose'
import { hexToRgb } from './Palette'
import { parsePixelMap } from './PixelMap'

/** A fixed-colour UI pixel map. `glyphs`: extra same-size maps by name (e.g. digits). */
export interface IconDef {
  id: string
  size: [number, number]
  rows: string[]
  colors: Record<string, string>
  glyphs?: Record<string, string[]>
}

const HEX = /^#[0-9a-fA-F]{6}$/

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Checks shape, colours, rows and glyphs. Throws `icon <id>: …`. */
export function validateIcon(def: unknown): IconDef {
  const id = isObj(def) && typeof def.id === 'string' ? def.id : '?'
  const bad = (msg: string): never => {
    throw new Error(`icon ${id}: ${msg}`)
  }
  if (!isObj(def) || id === '?') return bad('id must be a string')
  const { size, rows, colors, glyphs } = def
  if (!Array.isArray(size) || size.length !== 2 || !size.every((n) => Number.isInteger(n) && n > 0))
    return bad('size must be [w, h] positive integers')
  if (!isObj(colors)) return bad('colors must be an object')
  for (const [role, hex] of Object.entries(colors))
    if (role.length !== 1 || role === '.' || typeof hex !== 'string' || !HEX.test(hex))
      bad(`colors '${role}' must map one char to #rrggbb`)
  const roles = new Set(['.', ...Object.keys(colors)])
  const check = (where: string, r: unknown): void => {
    if (!Array.isArray(r) || !r.every((s) => typeof s === 'string'))
      bad(`${where}rows must be strings`)
    try {
      parsePixelMap(r as string[], size as [number, number], roles)
    } catch (e) {
      bad(`${where}${(e as Error).message}`)
    }
  }
  check('', rows)
  if (glyphs !== undefined) {
    if (!isObj(glyphs)) return bad('glyphs must be an object')
    for (const [name, g] of Object.entries(glyphs)) check(`glyph ${name}: `, g)
  }
  return def as unknown as IconDef
}

/** Paints `rows`, or the named glyph, with the icon's own colours; '.' stays transparent. */
export function composeIcon(def: IconDef, glyph?: string): FrameBuffer {
  const rows = glyph === undefined ? def.rows : def.glyphs?.[glyph]
  if (rows === undefined) throw new Error(`icon ${def.id}: no glyph '${glyph}'`)
  const [w, h] = def.size
  const rgba = new Uint8ClampedArray(w * h * 4)
  rows.forEach((row, y) => {
    for (let x = 0; x < w; x++)
      if (row[x] !== '.') rgba.set([...hexToRgb(def.colors[row[x]]), 255], (y * w + x) * 4)
  })
  return { w, h, rgba }
}
