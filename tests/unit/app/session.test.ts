import { describe, expect, it, vi } from 'vitest'
import { TEST_RULES as R } from '../economy/fixtures'
import { RELICS, SPECIES } from '@domain/sprites/catalog'
import { allVariants } from '@domain/sprites/SpriteRegistry'
import { resolveVariant } from '@domain/sprites/Palette'
import { createHomeVillage, type JoinInput } from '@domain/village/Joining'
import { toSnapshot, type SaveCatalog, type VillageSnapshot } from '@domain/save/Snapshot'
import { AUTOSAVE_MS, Session, type SceneApi, type SessionEnv } from '@app/session'
import type { Store } from '@app/store'

const input: JoinInput = {
  species: SPECIES,
  variantsOf: (_id, sp) => allVariants(sp),
  bodyScaleOf: (id, v) => resolveVariant(SPECIES[id], v).bodyScale,
}
const catalog: SaveCatalog = {
  species: Object.keys(SPECIES),
  skins: Object.keys(R.skins),
  kinds: Object.keys(R.artifacts),
  variants: Object.fromEntries(Object.entries(SPECIES).map(([id, sp]) => [id, allVariants(sp)])),
  relics: RELICS.map((r) => r.id),
}
const base = createHomeVillage(5, input, R)
const T0 = 1_700_000_000_000
const HOUR = 3_600_000
const snapAt = (savedAt: number): VillageSnapshot => toSnapshot(base, [0, 1], savedAt)
const rawAt = (savedAt: number): string => JSON.stringify(snapAt(savedAt))

function setup(kind: 'saved' | 'readonly', stored: string | null, now = T0 + HOUR) {
  let raw = stored
  let externalCb: (() => void) | undefined
  const log: string[] = []
  const store: Store = {
    read: () => raw,
    write: vi.fn((r: string) => {
      raw = r
      log.push('write')
      return true
    }),
    quarantine: vi.fn(),
    onExternal: (cb) => {
      externalCb = cb
      return () => {
        externalCb = undefined
      }
    },
  }
  const api: SceneApi = {
    snapshot: vi.fn((savedAt: number) => snapAt(savedAt)),
    restart: vi.fn(() => void log.push('restart')),
    reward: vi.fn(() => void log.push('reward')),
    setOwner: vi.fn(),
  }
  const clock = { now }
  const docL = new Map<string, () => void>()
  const winL = new Map<string, (e?: { persisted: boolean }) => void>()
  const intervals = new Map<number, () => void>()
  const delays: number[] = []
  let nextId = 1
  const doc = {
    hidden: false,
    addEventListener: (t: string, l: () => void) => void docL.set(t, l),
    removeEventListener: (t: string) => void docL.delete(t),
  }
  const env: SessionEnv = {
    now: () => clock.now,
    doc: doc as never,
    win: {
      addEventListener: ((t: string, l: (e?: { persisted: boolean }) => void) =>
        void winL.set(t, l)) as never,
      removeEventListener: ((t: string) => void winL.delete(t)) as never,
      setInterval: ((cb: () => void, ms: number) => {
        delays.push(ms)
        intervals.set(nextId, cb)
        return nextId++
      }) as never,
      clearInterval: ((id: number) => void intervals.delete(id)) as never,
    },
  }
  const session = new Session(kind, store, catalog, env, R)
  return {
    session,
    store,
    api,
    log,
    clock,
    doc,
    writes: () => vi.mocked(store.write).mock.calls.length,
    setStored: (r: string) => void (raw = r),
    external: () => externalCb?.(),
    tick: () => intervals.forEach((cb) => cb()),
    intervals,
    delays,
    listeners: () => docL.size + winL.size + intervals.size + (externalCb ? 1 : 0),
    hide: () => {
      doc.hidden = true
      docL.get('visibilitychange')?.()
    },
    show: () => {
      doc.hidden = false
      docL.get('visibilitychange')?.()
    },
    pagehide: () => winL.get('pagehide')?.(),
    pageshow: (persisted: boolean) => winL.get('pageshow')?.({ persisted }),
  }
}

describe('Session.initial', () => {
  it('is null for an empty store', () => {
    const t = setup('saved', null)
    expect(t.session.initial()).toBeNull()
    expect(t.store.quarantine).not.toHaveBeenCalled()
  })
  it('quarantines a broken text and returns null', () => {
    const t = setup('saved', '{nope')
    expect(t.session.initial()).toBeNull()
    expect(t.store.quarantine).toHaveBeenCalledExactlyOnceWith('{nope')
  })
  it('readonly leaves a broken text alone', () => {
    const t = setup('readonly', '{nope')
    expect(t.session.initial()).toBeNull()
    expect(t.store.quarantine).not.toHaveBeenCalled()
  })
  it('returns the stored village', () => {
    const t = setup('saved', rawAt(T0))
    expect(t.session.initial()?.savedAt).toBe(T0)
  })
})

describe('Session (saved)', () => {
  it('attach rewards the time away, then saves once with env.now()', () => {
    const t = setup('saved', rawAt(T0), T0 + 2 * HOUR)
    t.session.initial()
    t.session.attach(t.api)
    expect(t.api.reward).toHaveBeenCalledExactlyOnceWith(2 * HOUR)
    expect(t.log).toEqual(['reward', 'write'])
    expect(t.api.snapshot).toHaveBeenCalledWith(T0 + 2 * HOUR)
  })
  it('caps the reward at the offline cap', () => {
    const t = setup('saved', rawAt(T0), T0 + 100 * HOUR)
    t.session.initial()
    t.session.attach(t.api)
    expect(t.api.reward).toHaveBeenCalledWith(R.offline.capMs)
  })
  it('skips the reward for a short, bad or missing past, but still saves', () => {
    for (const stored of [rawAt(T0), rawAt(NaN), null]) {
      const t = setup('saved', stored, stored === rawAt(T0) ? T0 + 1000 : T0)
      t.session.initial()
      t.session.attach(t.api)
      expect(t.api.reward).not.toHaveBeenCalled()
      expect(t.writes()).toBe(1)
    }
  })
  it('changed() saves', () => {
    const t = setup('saved', null)
    t.session.initial()
    t.session.attach(t.api)
    t.session.changed()
    expect(t.writes()).toBe(2)
  })
  it('asks for one interval, every 30 s', () => {
    const t = setup('saved', null)
    t.session.initial()
    t.session.attach(t.api)
    expect(t.delays).toEqual([30_000])
  })
  it('a hidden pageshow(true) does not take the save back', () => {
    const t = setup('saved', null)
    t.session.initial()
    t.session.attach(t.api)
    t.pagehide()
    t.doc.hidden = true
    t.pageshow(true)
    t.tick()
    expect(t.writes()).toBe(2)
  })
  it('the 30 s timer saves', () => {
    const t = setup('saved', null)
    t.session.initial()
    t.session.attach(t.api)
    expect(AUTOSAVE_MS).toBe(30_000)
    t.tick()
    expect(t.writes()).toBe(2)
  })
  it('hidden saves once and stops all saving; pagehide after hidden adds nothing', () => {
    const t = setup('saved', null)
    t.session.initial()
    t.session.attach(t.api)
    t.hide()
    expect(t.writes()).toBe(2)
    t.tick()
    t.session.changed()
    t.pagehide()
    expect(t.writes()).toBe(2)
  })
  it('pagehide while visible saves', () => {
    const t = setup('saved', null)
    t.session.initial()
    t.session.attach(t.api)
    t.pagehide()
    expect(t.writes()).toBe(2)
  })
  it('pageshow from the back-forward cache takes the save back after pagehide', () => {
    const t = setup('saved', null)
    t.session.initial()
    t.session.attach(t.api)
    t.pagehide()
    t.tick()
    expect(t.writes()).toBe(2)
    t.pageshow(false)
    t.tick()
    expect(t.writes()).toBe(2)
    t.pageshow(true)
    expect(t.writes()).toBe(3)
    t.tick()
    expect(t.writes()).toBe(4)
  })
  it('visible with a newer store: restart, then reward, then save', () => {
    const t = setup('saved', rawAt(T0), T0 + HOUR)
    t.session.initial()
    t.session.attach(t.api)
    t.hide()
    t.setStored(rawAt(T0 + 2 * HOUR)) // another tab saved later
    t.clock.now = T0 + 5 * HOUR
    t.log.length = 0
    t.show()
    expect(t.log).toEqual(['restart', 'reward', 'write'])
    expect(t.api.restart).toHaveBeenCalledWith(expect.objectContaining({ savedAt: T0 + 2 * HOUR }))
    expect(t.api.reward).toHaveBeenLastCalledWith(3 * HOUR)
    t.tick()
    expect(t.writes()).toBe(4) // attach, hide, show, tick: saving again
  })
  it('visible with my own save still stored: no restart, reward since my save', () => {
    const t = setup('saved', rawAt(T0), T0 + HOUR)
    t.session.initial()
    t.session.attach(t.api)
    t.hide()
    t.clock.now = T0 + 4 * HOUR
    t.log.length = 0
    t.show()
    expect(t.api.restart).not.toHaveBeenCalled()
    expect(t.log).toEqual(['reward', 'write'])
    expect(t.api.reward).toHaveBeenLastCalledWith(3 * HOUR)
  })
  it('visible with a broken or missing store keeps going without restart', () => {
    const t = setup('saved', null, T0 + HOUR)
    t.session.initial()
    t.session.attach(t.api)
    t.hide()
    t.setStored('{bad')
    t.clock.now = T0 + 3 * HOUR
    t.show()
    expect(t.api.restart).not.toHaveBeenCalled()
    expect(t.store.quarantine).toHaveBeenCalledWith('{bad')
    expect(t.api.reward).toHaveBeenLastCalledWith(2 * HOUR)
  })
  it('a newer store with a bad savedAt is not newer', () => {
    const t = setup('saved', rawAt(T0), T0 + HOUR)
    t.session.initial()
    t.session.attach(t.api)
    t.hide()
    t.setStored(rawAt(NaN))
    t.show()
    expect(t.api.restart).not.toHaveBeenCalled()
  })
  it('external while visible: stop saving and hide decor', () => {
    const t = setup('saved', null)
    t.session.initial()
    t.session.attach(t.api)
    t.external()
    expect(t.api.setOwner).toHaveBeenCalledExactlyOnceWith({ saving: false, decor: false })
    t.session.changed()
    t.tick()
    expect(t.writes()).toBe(1)
  })
  it('external while hidden changes nothing', () => {
    const t = setup('saved', null)
    t.session.initial()
    t.session.attach(t.api)
    t.hide()
    vi.mocked(t.api.setOwner).mockClear()
    t.external()
    expect(t.api.setOwner).not.toHaveBeenCalled()
  })
  it('after an external stop, becoming visible again takes the save back', () => {
    const t = setup('saved', rawAt(T0), T0 + HOUR)
    t.session.initial()
    t.session.attach(t.api)
    t.external()
    t.setStored(rawAt(T0 + HOUR + 1))
    t.hide()
    t.show()
    expect(t.api.restart).toHaveBeenCalled()
    expect(t.api.setOwner).toHaveBeenLastCalledWith({ saving: true, decor: true })
    t.session.changed()
    expect(t.writes()).toBe(3)
  })
  it('does not write if attached while hidden, until visible', () => {
    const t = setup('saved', null)
    t.doc.hidden = true
    t.session.initial()
    t.session.attach(t.api)
    t.tick()
    t.session.changed()
    expect(t.writes()).toBe(0)
  })
  it('dispose removes every listener and timer', () => {
    const t = setup('saved', null)
    t.session.initial()
    t.session.attach(t.api)
    expect(t.listeners()).toBeGreaterThan(0)
    t.session.dispose()
    expect(t.listeners()).toBe(0)
    const n = t.writes()
    t.tick()
    t.hide()
    t.external()
    t.pagehide()
    expect(t.writes()).toBe(n)
  })
})

describe('Session (readonly)', () => {
  it('never writes, whatever happens', () => {
    const t = setup('readonly', rawAt(T0))
    t.session.initial()
    t.session.attach(t.api)
    t.tick()
    t.hide()
    t.show()
    t.pagehide()
    t.session.changed()
    expect(t.writes()).toBe(0)
    expect(t.api.reward).not.toHaveBeenCalled()
  })
  it('external with a newer save restarts', () => {
    const t = setup('readonly', rawAt(T0))
    t.session.initial()
    t.session.attach(t.api)
    t.setStored(rawAt(T0 + HOUR))
    t.external()
    expect(t.api.restart).toHaveBeenCalledWith(expect.objectContaining({ savedAt: T0 + HOUR }))
  })
  it('external with the same save does not restart', () => {
    const t = setup('readonly', rawAt(T0))
    t.session.initial()
    t.session.attach(t.api)
    t.external()
    expect(t.api.restart).not.toHaveBeenCalled()
  })
  it('saves while hidden: no restart until shown, then one restart to the newest', () => {
    const t = setup('readonly', rawAt(T0))
    t.session.initial()
    t.session.attach(t.api)
    t.hide()
    for (let k = 1; k <= 60; k++) {
      t.setStored(rawAt(T0 + k * AUTOSAVE_MS))
      t.external()
    }
    expect(t.api.restart).not.toHaveBeenCalled()
    t.show()
    expect(t.api.restart).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ savedAt: T0 + 60 * AUTOSAVE_MS }),
    )
    t.hide()
    t.show()
    expect(t.api.restart).toHaveBeenCalledOnce()
  })
  it('dispose unhooks the external listener', () => {
    const t = setup('readonly', rawAt(T0))
    t.session.initial()
    t.session.attach(t.api)
    t.session.dispose()
    expect(t.listeners()).toBe(0)
  })
})

describe('Session reward baseline', () => {
  it('attached while hidden: the time away is paid once, not again when shown', () => {
    const t = setup('saved', rawAt(T0), T0 + HOUR)
    t.doc.hidden = true
    t.session.initial()
    t.session.attach(t.api)
    t.clock.now = T0 + 3 * HOUR
    t.show()
    const paid = vi.mocked(t.api.reward).mock.calls.map((c) => c[0])
    expect(paid).toEqual([HOUR, 2 * HOUR])
  })
  it('a store that keeps failing does not re-pay time the tab spent running', () => {
    const t = setup('saved', rawAt(T0), T0 + HOUR)
    vi.mocked(t.store.write).mockReturnValue(false)
    t.session.initial()
    t.session.attach(t.api)
    t.clock.now = T0 + 5 * HOUR // running and visible the whole time
    t.hide()
    t.clock.now = T0 + 5 * HOUR + 1000
    t.show()
    expect(vi.mocked(t.api.reward).mock.calls.map((c) => c[0])).toEqual([HOUR])
  })
  it('hidden then shown again pays only the hidden stretch, each time', () => {
    const t = setup('saved', rawAt(T0), T0 + HOUR)
    t.session.initial()
    t.session.attach(t.api)
    t.clock.now = T0 + 2 * HOUR
    t.hide()
    t.clock.now = T0 + 3 * HOUR
    t.show()
    t.clock.now = T0 + 4 * HOUR
    t.hide()
    t.clock.now = T0 + 6 * HOUR
    t.show()
    expect(vi.mocked(t.api.reward).mock.calls.map((c) => c[0])).toEqual([HOUR, HOUR, 2 * HOUR])
  })
})
