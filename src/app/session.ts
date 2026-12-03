import { ownerStep, type Owner, type OwnerDo, type OwnerEvent } from '@domain/save/Ownership'
import { parseSnapshot, type SaveCatalog, type VillageSnapshot } from '@domain/save/Snapshot'
import { elapsedSince } from '@domain/economy/Offline'
import type { EconomyRules } from '@domain/economy/Rules'
import type { Store } from './store'

export const AUTOSAVE_MS = 30_000

/** What the scene gives the session (the scene side is task 14). */
export interface SceneApi {
  snapshot(savedAt: number): VillageSnapshot
  restart(snap: VillageSnapshot): void
  reward(elapsedMs: number): void
  setOwner(o: Owner): void
}

export interface SessionEnv {
  now: () => number
  doc: Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'>
  win: Pick<Window, 'addEventListener' | 'removeEventListener' | 'setInterval' | 'clearInterval'>
}

/** Loads, autosaves and follows other tabs. A `readonly` session never writes. */
export class Session {
  private api?: SceneApi
  private owner: Owner = { saving: false, decor: false }
  /** `savedAt` of the newest save this tab loaded or wrote; a stored one past it is news. */
  private mine = NaN
  /** Start of the stretch not yet paid as time away; moves when paid, when hidden, on restart. */
  private rewardFrom = NaN
  private offs: (() => void)[] = []

  constructor(
    private readonly kind: 'saved' | 'readonly',
    private readonly store: Store,
    private readonly catalog: SaveCatalog,
    private readonly env: SessionEnv,
    private readonly rules: EconomyRules,
  ) {}

  /** The stored village, or null for none. A text that cannot be read is kept aside (saved only). */
  initial(): VillageSnapshot | null {
    const snap = this.load()
    if (snap) this.mine = this.rewardFrom = snap.savedAt
    return snap
  }

  attach(api: SceneApi): void {
    this.api = api
    this.owner = {
      saving: this.kind === 'saved' && !this.env.doc.hidden,
      decor: this.kind === 'saved',
    }
    const { doc, win } = this.env
    const onVis = (): void => this.step(doc.hidden ? 'hidden' : 'visible')
    doc.addEventListener('visibilitychange', onVis)
    this.offs.push(() => doc.removeEventListener('visibilitychange', onVis))
    if (this.kind === 'saved') {
      this.rewardSince()
      this.save()
      const timer = win.setInterval(() => this.save(), AUTOSAVE_MS)
      const onHide = (): void => this.step('hidden')
      // Back from the back-forward cache: pagehide stopped saving and visibilitychange may not come.
      const onShow = (e: PageTransitionEvent): void => {
        if (e.persisted && !doc.hidden) this.step('visible')
      }
      win.addEventListener('pagehide', onHide)
      win.addEventListener('pageshow', onShow)
      this.offs.push(
        () => win.clearInterval(timer),
        () => win.removeEventListener('pagehide', onHide),
        () => win.removeEventListener('pageshow', onShow),
      )
    }
    this.offs.push(this.store.onExternal(() => this.step('external')))
  }

  /** After a player action. */
  changed(): void {
    this.save()
  }

  dispose(): void {
    for (const off of this.offs) off()
    this.offs = []
  }

  private load(): VillageSnapshot | null {
    const raw = this.store.read()
    if (raw === null) return null
    const snap = parseSnapshot(raw, this.catalog)
    if (!snap && this.kind === 'saved') this.store.quarantine(raw)
    return snap
  }

  private step(ev: OwnerEvent): void {
    const r = ownerStep(this.owner, ev, this.kind, this.env.doc.hidden)
    const changed = r.owner.saving !== this.owner.saving || r.owner.decor !== this.owner.decor
    this.owner = r.owner
    if (ev === 'hidden' && this.kind === 'saved') this.rewardFrom = this.env.now()
    if (changed) this.api?.setOwner(r.owner)
    for (const d of r.do) this.run(d)
    if (r.do.includes('reward')) this.save() // what was earned is kept even if the tab dies now
  }

  private run(d: OwnerDo): void {
    if (d === 'save') this.write()
    else if (d === 'reload') this.reload()
    else this.rewardSince()
  }

  /** Follows the stored village only when it is newer than what this tab last loaded or wrote. */
  private reload(): void {
    const snap = this.load()
    if (!snap || !Number.isFinite(snap.savedAt) || snap.savedAt <= this.mine) return
    this.mine = this.rewardFrom = snap.savedAt
    this.api?.restart(snap)
  }

  private rewardSince(): void {
    const now = this.env.now()
    const ms = elapsedSince(this.rewardFrom, now, this.rules)
    if (ms <= 0) return
    this.rewardFrom = now
    this.api?.reward(ms)
  }

  private save(): void {
    if (this.owner.saving) this.write()
  }

  private write(): void {
    if (!this.api) return
    const savedAt = this.env.now()
    if (this.store.write(JSON.stringify(this.api.snapshot(savedAt)))) this.mine = savedAt
  }
}
