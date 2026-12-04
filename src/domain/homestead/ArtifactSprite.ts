import { paintTile } from '../background/ForestPlan'
import type { FrameBuffer } from '../sprites/Compose'
import { hexToRgb } from '../sprites/Palette'
import { parsePixelMap, TILE_ROLES } from '../sprites/PixelMap'
import type { TileDef } from '../sprites/types'

/** A building/stash pixel map. `fixed`: season-independent colours (role char -> #rrggbb). */
export interface ArtifactSprite extends TileDef {
  fixed?: Record<string, string>
}

const HEX = /^#[0-9a-fA-F]{6}$/

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Checks shape, rows, roles and fixed colours. Throws `artifact <id>: …`. */
export function validateArtifactSprite(def: unknown): ArtifactSprite {
  const id = isObj(def) && typeof def.id === 'string' ? def.id : '?'
  const bad = (msg: string): never => {
    throw new Error(`artifact ${id}: ${msg}`)
  }
  if (!isObj(def) || id === '?') return bad('id must be a string')
  const { size, rows, ground, fixed } = def
  if (!Array.isArray(size) || size.length !== 2 || !size.every((n) => Number.isInteger(n) && n > 0))
    return bad('size must be [w, h] positive integers')
  if (!Array.isArray(rows) || !rows.every((r) => typeof r === 'string'))
    return bad('rows must be strings')
  if (fixed !== undefined) {
    if (!isObj(fixed)) return bad('fixed must be an object')
    for (const [role, hex] of Object.entries(fixed)) {
      if (role.length !== 1 || role === '.' || TILE_ROLES.has(role))
        bad(`fixed role '${role}' must be one char outside the palette roles`)
      if (typeof hex !== 'string' || !HEX.test(hex)) bad(`fixed '${role}' must be #rrggbb`)
    }
  }
  const roles = new Set([...TILE_ROLES, ...Object.keys(fixed ?? {})])
  try {
    parsePixelMap(rows as string[], size as [number, number], roles)
  } catch (e) {
    bad((e as Error).message)
  }
  if (!Number.isInteger(ground) || (ground as number) < 0 || (ground as number) >= size[1])
    bad('ground must be a row inside the map')
  return def as unknown as ArtifactSprite
}

/** Paints palette roles with `paintTile`, then the fixed roles on top. */
export function composeArtifact(def: ArtifactSprite, palette: Record<string, string>): FrameBuffer {
  const fixed = def.fixed ?? {}
  const rows = def.rows.map((r) => [...r].map((c) => (fixed[c] === undefined ? c : '.')).join(''))
  for (const row of rows)
    for (const role of row)
      if (role !== '.' && palette[role] === undefined)
        throw new Error(`artifact ${def.id}: palette has no role '${role}'`)
  const buf = paintTile({ ...def, rows }, palette)
  def.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const hex = fixed[row[x]]
      if (hex !== undefined) buf.rgba.set([...hexToRgb(hex), 255], (y * buf.w + x) * 4)
    }
  })
  return buf
}
