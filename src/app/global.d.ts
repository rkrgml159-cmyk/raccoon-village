import type { DateContext } from '@domain/time/DateContext'
import type { Resident } from '@domain/resident/Resident'
import type { Duet } from '@domain/social/Duets'
import type { Bubble } from '@domain/speech/Bubbles'
import type { VillageState } from '@domain/village/Simulation'
import type { Inventory } from '@domain/economy/Inventory'
import type { Artifact } from '@domain/homestead/Homestead'
import type { DecorState } from '@domain/homestead/DecorMenu'
import type { Owner } from '@domain/save/Ownership'
import type { VillageSnapshot } from '@domain/save/Snapshot'
import type { VillageKind } from './query'

declare global {
  interface Window {
    /** Test-only clock values for a saved village (set with addInitScript; the address cannot). */
    __rvTest?: { at?: string; speed?: number }
    /** Read-only probe for e2e/screenshot tooling. */
    __rv?: {
      ready: boolean
      ctx: DateContext
      residents: Resident[]
      resident: Resident
      audio: 'off' | 'running' | 'suspended' | 'unavailable'
      duets: Duet[]
      duetLog: VillageState['duetLog']
      bubbles: Bubble[]
      /** Present only with ?debug=1. */
      minds?: VillageState['minds']
      /** Screen-space feet position per resident (same order as `residents`). */
      positions: { x: number; y: number }[]
      village: VillageKind
      inventory: Inventory
      artifacts: Artifact[]
      /** Decor mode ('off' outside it). */
      mode: DecorState['mode']
      /** Screen boxes of the tappable decor controls (filled by the decor screen). */
      hit: { key: string; x: number; y: number; w: number; h: number }[]
      /** Whether this tab saves and shows the decor button (saved and read-only villages). */
      owner?: Owner
      /** The saved village's story (chapter, relics found in order, relics not yet looked at). */
      story?: { chapter: number; relics: string[]; unseen: number }
      /** The chapter name on screen, while it shows. */
      caption?: string
      /** The newcomer the village stands still for, during a hush. */
      hush?: string
      /** The open codex and the relic picked in it (decor mode `book` only). */
      book?: { pick?: string }
      /** The village as it would be saved now. */
      snapshot(): VillageSnapshot
    }
  }
}

export {}
