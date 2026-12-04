export const KEY = 'rv.village'
export const BAD_KEY = 'rv.village.bad'

/** The only place that touches storage. Every failure (no storage, private mode, full) is soft. */
export interface Store {
  read(): string | null
  write(raw: string): boolean
  /** Keeps a text that could not be read (the last one only). */
  quarantine(raw: string): void
  /** `cb` runs when another tab changes the save. Returns the unsubscribe. */
  onExternal(cb: () => void): () => void
}

export function createStore(
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined,
  win: Pick<Window, 'addEventListener' | 'removeEventListener'>,
): Store {
  let warned = false
  const fail = (e: unknown): false => {
    if (!warned) {
      warned = true
      console.warn('village save failed', e)
    }
    return false
  }
  return {
    read() {
      try {
        return storage?.getItem(KEY) ?? null
      } catch {
        return null
      }
    },
    write(raw) {
      if (!storage) return fail('no storage')
      try {
        storage.setItem(KEY, raw)
        return true
      } catch (e) {
        return fail(e)
      }
    },
    quarantine(raw) {
      try {
        storage?.setItem(BAD_KEY, raw)
      } catch {
        // nothing more to do: the bad text is simply not kept
      }
    },
    onExternal(cb) {
      const h = (e: StorageEvent): void => {
        if (e.key === KEY) cb()
      }
      win.addEventListener('storage', h)
      return () => win.removeEventListener('storage', h)
    },
  }
}
