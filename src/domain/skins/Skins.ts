import { spend } from '../economy/Inventory'
import type { EconomyRules } from '../economy/Rules'
import type { Homestead, Refusal, SkinSet, SkinSlot } from '../homestead/Homestead'
import type { RigDef, SpriteState } from '../sprites/types'

export interface SkinDef {
  id: string
  slot: SkinSlot
  anchor: string
  layer: 'above' | 'below'
  rows: string[]
  /** Role character -> #rrggbb ('.' is transparent). */
  colors: Record<string, string>
  /** One entry per rig. */
  rigs: Record<string, { offset: [number, number]; rows?: string[] }>
  /** Extra offset per species (horns, hair). */
  species?: Record<string, [number, number]>
  hide?: SpriteState[]
}

export interface SkinLayer {
  anchor: string
  layer: 'above' | 'below'
  offset: [number, number]
  rows: string[]
  colors: Record<string, string>
  slot: SkinSlot
  hide: readonly SpriteState[]
}

const SLOTS: SkinSlot[] = ['head', 'hand', 'neck', 'back']
const HEX = /^#[0-9a-fA-F]{6}$/

function checkRows(rows: unknown, colors: Record<string, string>, what: string): string[] {
  if (!Array.isArray(rows) || rows.length === 0 || rows.some((r) => typeof r !== 'string')) {
    throw new Error(`${what}: rows must be a non-empty string array`)
  }
  const list = rows as string[]
  if (list.some((r) => r.length !== list[0].length)) throw new Error(`${what}: ragged rows`)
  for (const ch of list.join('')) {
    if (ch !== '.' && !(ch in colors)) throw new Error(`${what}: no colour for '${ch}'`)
  }
  return list
}

export function validateSkin(def: unknown, rigs: Record<string, RigDef>): SkinDef {
  const d = def as Partial<SkinDef> | null
  if (!d || typeof d !== 'object' || typeof d.id !== 'string')
    throw new Error('skin ?: not an object')
  const bad = (msg: string): never => {
    throw new Error(`skin ${d.id}: ${msg}`)
  }
  if (!SLOTS.includes(d.slot as SkinSlot)) bad(`bad slot ${String(d.slot)}`)
  if (d.layer !== 'above' && d.layer !== 'below') bad(`bad layer ${String(d.layer)}`)
  if (typeof d.anchor !== 'string') bad('anchor missing')
  const colors = d.colors ?? {}
  for (const [ch, c] of Object.entries(colors)) {
    if (ch.length !== 1 || !HEX.test(c)) bad(`bad colour ${ch}=${c}`)
  }
  const prefix = `skin ${d.id}`
  checkRows(d.rows, colors, prefix)
  for (const [name, rig] of Object.entries(rigs)) {
    const r = d.rigs?.[name]
    if (!r) bad(`rig ${name} missing`)
    if (r?.rows) checkRows(r.rows, colors, `${prefix}: rig ${name}`)
    for (const [state, frames] of Object.entries(rig.frames)) {
      frames.forEach((f, i) => {
        if (!((d.anchor as string) in f.anchors)) {
          bad(`anchor ${d.anchor} missing in ${name}/${state}/${i}`)
        }
      })
    }
  }
  return d as SkinDef
}

export function unlock(home: Homestead, id: string, rules: EconomyRules): Homestead | Refusal {
  const price = rules.skins[id]
  if (price === undefined) return 'invalid'
  if (home.unlockedSkins.includes(id)) return home
  const inventory = spend(home.inventory, 'glint', price)
  if (!inventory) return 'short'
  return { ...home, inventory, unlockedSkins: [...home.unlockedSkins, id] }
}

/** Wearing the skin already on its slot takes it off. */
export function wear(
  home: Homestead,
  residentId: string,
  id: string,
  defs: Record<string, SkinDef>,
): Homestead | Refusal {
  const def = defs[id]
  if (!def || !home.unlockedSkins.includes(id)) return 'invalid'
  const set: SkinSet = { ...home.skins[residentId] }
  if (set[def.slot] === id) delete set[def.slot]
  else set[def.slot] = id
  return { ...home, skins: { ...home.skins, [residentId]: set } }
}

export function skinKey(set: SkinSet | undefined): string {
  return Object.values(set ?? {})
    .sort()
    .join(',')
}

/** Layers in fixed slot order so the cache key and the picture agree. */
export function skinLayers(
  set: SkinSet | undefined,
  defs: Record<string, SkinDef>,
  rig: string,
  species: string,
): SkinLayer[] {
  const out: SkinLayer[] = []
  for (const slot of SLOTS) {
    const def = set?.[slot] ? defs[set[slot]] : undefined
    const r = def?.rigs[rig]
    if (!def || !r) continue
    const [dx, dy] = def.species?.[species] ?? [0, 0]
    out.push({
      anchor: def.anchor,
      layer: def.layer,
      offset: [r.offset[0] + dx, r.offset[1] + dy],
      rows: r.rows ?? def.rows,
      colors: def.colors,
      slot,
      hide: def.hide ?? [],
    })
  }
  return out
}
