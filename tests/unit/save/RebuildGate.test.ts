import { describe, expect, it } from 'vitest'
import { RebuildGate } from '@domain/save/RebuildGate'

describe('RebuildGate', () => {
  it('starts idle', () => {
    expect(new RebuildGate().pending).toBe(false)
  })
  it('the first request is accepted, a second while waiting is not', () => {
    const g = new RebuildGate()
    expect(g.request()).toBe(true)
    expect(g.request()).toBe(false)
    expect(g.pending).toBe(true)
  })
  it('take reports a queued rebuild once and clears it', () => {
    const g = new RebuildGate()
    g.request()
    expect(g.pending).toBe(true)
    expect(g.take()).toBe(true)
    expect(g.pending).toBe(false)
    expect(g.take()).toBe(false)
  })
  it('take on an idle gate is false', () => {
    expect(new RebuildGate().take()).toBe(false)
  })
  it('after take, a new request is accepted again', () => {
    const g = new RebuildGate()
    g.request()
    g.take()
    expect(g.request()).toBe(true)
  })
})
