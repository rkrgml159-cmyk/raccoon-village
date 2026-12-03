import { describe, expect, it } from 'vitest'
import { ownerStep, type Owner } from '@domain/save/Ownership'

const ON: Owner = { saving: true, decor: true }
const OFF: Owner = { saving: false, decor: false }

describe('ownerStep', () => {
  it('saved + hidden: a saving tab saves once and stops', () => {
    expect(ownerStep(ON, 'hidden', 'saved', true)).toEqual({
      owner: { saving: false, decor: true },
      do: ['save'],
    })
  })
  it('saved + hidden: a tab that was not saving has nothing to save', () => {
    expect(ownerStep(OFF, 'hidden', 'saved', true)).toEqual({ owner: OFF, do: [] })
  })
  it('saved + visible: reload, reward and own the save again', () => {
    expect(ownerStep(OFF, 'visible', 'saved', false)).toEqual({
      owner: ON,
      do: ['reload', 'reward'],
    })
  })
  it('saved + external while visible: stop saving and hide decor', () => {
    expect(ownerStep(ON, 'external', 'saved', false)).toEqual({ owner: OFF, do: [] })
  })
  it('saved + external while hidden: nothing changes', () => {
    const o = { saving: false, decor: true }
    expect(ownerStep(o, 'external', 'saved', true)).toEqual({ owner: o, do: [] })
  })
  it('readonly + external while visible: reload', () => {
    expect(ownerStep(OFF, 'external', 'readonly', false)).toEqual({ owner: OFF, do: ['reload'] })
  })
  it('readonly + external while hidden: no reload yet, only remembers it is behind', () => {
    expect(ownerStep(OFF, 'external', 'readonly', true)).toEqual({
      owner: { ...OFF, behind: true },
      do: [],
    })
  })
  it('readonly: many saves while hidden, then shown, reload exactly once', () => {
    let o: Owner = OFF
    let reloads = 0
    const feed = (ev: 'hidden' | 'visible' | 'external', hidden: boolean): void => {
      const r = ownerStep(o, ev, 'readonly', hidden)
      o = r.owner
      reloads += r.do.filter((d) => d === 'reload').length
    }
    feed('hidden', true)
    for (let k = 0; k < 60; k++) feed('external', true)
    expect(reloads).toBe(0)
    feed('visible', false)
    expect(reloads).toBe(1)
    expect(o.behind).toBeFalsy()
    feed('hidden', true)
    feed('visible', false)
    expect(reloads).toBe(1)
  })
  it('readonly never saves', () => {
    for (const ev of ['hidden', 'visible', 'external'] as const)
      for (const hidden of [true, false])
        expect(ownerStep(ON, ev, 'readonly', hidden).do).not.toContain('save')
  })
  it('readonly + hidden/visible: nothing', () => {
    expect(ownerStep(OFF, 'visible', 'readonly', false)).toEqual({ owner: OFF, do: [] })
    expect(ownerStep(OFF, 'hidden', 'readonly', true)).toEqual({ owner: OFF, do: [] })
  })
})
