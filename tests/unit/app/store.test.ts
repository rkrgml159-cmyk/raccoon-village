import { afterEach, describe, expect, it, vi } from 'vitest'
import { BAD_KEY, KEY, createStore } from '@app/store'

type Listener = (e: unknown) => void
function fakeWin() {
  const ls = new Map<string, Set<Listener>>()
  return {
    addEventListener: (t: string, l: Listener) => {
      if (!ls.has(t)) ls.set(t, new Set())
      ls.get(t)!.add(l)
    },
    removeEventListener: (t: string, l: Listener) => void ls.get(t)?.delete(l),
    fire: (t: string, e: unknown) => ls.get(t)?.forEach((l) => l(e)),
    count: (t: string) => ls.get(t)?.size ?? 0,
  }
}
function memStorage() {
  const m = new Map<string, string>()
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  }
}

afterEach(() => vi.restoreAllMocks())

describe('createStore', () => {
  it('without storage: reads null, writes false, never throws', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const s = createStore(undefined, fakeWin() as never)
    expect(s.read()).toBeNull()
    expect(s.write('x')).toBe(false)
    expect(() => s.quarantine('x')).not.toThrow()
  })
  it('round-trips through KEY', () => {
    const st = memStorage()
    const s = createStore(st, fakeWin() as never)
    expect(s.write('abc')).toBe(true)
    expect(st.m.get(KEY)).toBe('abc')
    expect(s.read()).toBe('abc')
  })
  it('a setItem that throws gives false and warns only once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const st = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota')
      },
    }
    const s = createStore(st, fakeWin() as never)
    expect([s.write('a'), s.write('b'), s.write('c')]).toEqual([false, false, false])
    expect(warn).toHaveBeenCalledTimes(1)
  })
  it('a getItem that throws reads null', () => {
    const st = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {},
    }
    expect(createStore(st, fakeWin() as never).read()).toBeNull()
  })
  it('quarantine writes BAD_KEY and survives a failing setItem', () => {
    const st = memStorage()
    createStore(st, fakeWin() as never).quarantine('junk')
    expect(st.m.get(BAD_KEY)).toBe('junk')
    const bad = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota')
      },
    }
    expect(() => createStore(bad, fakeWin() as never).quarantine('junk')).not.toThrow()
  })
  it('onExternal fires only for storage events on KEY, and unsubscribes', () => {
    const win = fakeWin()
    const s = createStore(memStorage(), win as never)
    const cb = vi.fn()
    const off = s.onExternal(cb)
    win.fire('storage', { key: 'other' })
    win.fire('storage', { key: null })
    expect(cb).not.toHaveBeenCalled()
    win.fire('storage', { key: KEY })
    expect(cb).toHaveBeenCalledTimes(1)
    off()
    win.fire('storage', { key: KEY })
    expect(cb).toHaveBeenCalledTimes(1)
    expect(win.count('storage')).toBe(0)
  })
})
