import { describe, expect, it } from 'vitest'
import { RELICS, UI_ICONS } from '@domain/sprites/catalog'

const ICON_IDS = [...RELICS.map((r) => `relic-${r.id}`), 'book']

describe('relic book icons', () => {
  it.each(ICON_IDS)('%s: 12x12, outlined, at most 6 colours, at least 20 pixels', (id) => {
    const icon = UI_ICONS[id]
    expect(icon, id).toBeDefined()
    expect(icon.id).toBe(id)
    expect(icon.size).toEqual([12, 12])
    expect(icon.colors.D).toBe('#1e1a17')
    expect(Object.keys(icon.colors).length).toBeLessThanOrEqual(6)
    expect(icon.rows.join('').replace(/\./g, '').length).toBeGreaterThanOrEqual(20)
  })

  it('no two relic icons are the same picture', () =>
    expect(new Set(RELICS.map((r) => UI_ICONS[`relic-${r.id}`].rows.join('\n'))).size).toBe(17))
})
