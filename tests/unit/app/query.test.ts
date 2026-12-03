import { describe, it, expect } from 'vitest'
import { parseQuery, villageKind } from '@app/query'

describe('parseQuery', () => {
  it('parses all params', () =>
    expect(parseQuery('?at=2026-01-15T22:00&speed=600&seed=7&still=1&debug=1')).toEqual({
      at: '2026-01-15T22:00',
      speed: 600,
      n: 12,
      seed: 7,
      still: true,
      debug: true,
      spectate: true,
    }))
  it('defaults', () =>
    expect(parseQuery('')).toEqual({
      speed: 1,
      n: 12,
      still: false,
      debug: false,
      spectate: false,
    }))
  it('rejects bad speed', () => expect(parseQuery('?speed=-5').speed).toBe(1))
  it('rejects non-numeric speed and zero', () => {
    expect(parseQuery('?speed=abc').speed).toBe(1)
    expect(parseQuery('?speed=0').speed).toBe(1)
  })
  it('clamps sub-1 speed up to 1', () => {
    expect(parseQuery('?speed=0.5').speed).toBe(1)
    expect(parseQuery('?speed=0.001').speed).toBe(1)
  })
  it('clamps speed to 3600', () => expect(parseQuery('?speed=99999').speed).toBe(3600))
  it('accepts true for flags and ignores other values', () => {
    expect(parseQuery('?still=true&debug=true')).toMatchObject({ still: true, debug: true })
    expect(parseQuery('?still=0&debug=no')).toMatchObject({ still: false, debug: false })
  })
  it('ignores non-numeric seed and empty at', () => {
    expect(parseQuery('?seed=x&at=')).toEqual({
      speed: 1,
      n: 12,
      still: false,
      debug: false,
      spectate: true,
    })
  })
  it('drops an unparseable at', () => {
    expect(parseQuery('?at=garbage')).not.toHaveProperty('at')
    expect(parseQuery('?at=2026-01-15Tzz:00')).not.toHaveProperty('at')
  })
  it('parses sheet=raccoon', () => {
    expect(parseQuery('?sheet=raccoon').sheet).toBe('raccoon')
  })
  it('ignores empty sheet', () => {
    expect(parseQuery('?sheet=')).not.toHaveProperty('sheet')
  })
  it('n defaults to 12', () => expect(parseQuery('').n).toBe(12))
  it('n clamps to [1,40]', () => {
    expect(parseQuery('?n=0').n).toBe(1)
    expect(parseQuery('?n=999').n).toBe(40)
    expect(parseQuery('?n=7').n).toBe(7)
  })
  it('n=abc falls back to 12', () => {
    expect(parseQuery('?n=abc').n).toBe(12)
    expect(parseQuery('?n=').n).toBe(12)
  })
  it('species=all parsed', () => expect(parseQuery('?species=all').species).toBe('all'))
  it('species=foo ignored', () => expect(parseQuery('?species=foo')).not.toHaveProperty('species'))
  it('parses duet types and all, ignores others', () => {
    expect(parseQuery('?duet=greet').duet).toBe('greet')
    expect(parseQuery('?duet=sitTogether').duet).toBe('sitTogether')
    expect(parseQuery('?duet=makeUp').duet).toBe('makeUp')
    expect(parseQuery('?duet=all').duet).toBe('all')
    expect(parseQuery('?duet=dance')).not.toHaveProperty('duet')
    expect(parseQuery('?duet=')).not.toHaveProperty('duet')
  })
})

describe('spectate', () => {
  it('is false for time and view settings only', () => {
    expect(parseQuery('?at=2026-04-10T12:00&speed=60&debug=1&still=1').spectate).toBe(false)
    expect(parseQuery('').spectate).toBe(false)
  })
  it.each(['?n=3', '?seed=1', '?species=all', '?sheet=fox', '?duet=greet', '?demo=full'])(
    '%s is true',
    (q) => expect(parseQuery(q).spectate).toBe(true),
  )
  it('demo=full is kept, any other demo is dropped', () => {
    expect(parseQuery('?demo=full').demo).toBe('full')
    expect(parseQuery('?demo=x')).not.toHaveProperty('demo')
    expect(parseQuery('?demo=x').spectate).toBe(false)
  })
})

describe('villageKind', () => {
  it('play is the saved village unless spectating', () => {
    expect(villageKind('play', false, false)).toBe('saved')
    expect(villageKind('play', false, true)).toBe('saved')
    expect(villageKind('play', true, true)).toBe('spectator')
  })
  it('wallpaper is read-only only with a save and no spectate params', () => {
    expect(villageKind('wallpaper', false, true)).toBe('readonly')
    expect(villageKind('wallpaper', false, false)).toBe('spectator')
    expect(villageKind('wallpaper', true, true)).toBe('spectator')
  })
})
