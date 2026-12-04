import Phaser from 'phaser'
import { mulberry32 } from '@domain/rng'
import { FastClock, FixedClock, RealClock, type Clock } from '@domain/time/Clock'
import type { Mode } from '@domain/wallpaper/PowerPolicy'
import { VillageScene } from '@render/scenes/VillageScene'
import { WindSynth } from '@render/audio/WindSynth'
import { bindPowerPolicy } from './powerBinding'
import { ECONOMY, RELICS, SPECIES } from '@domain/sprites/catalog'
import { allVariants } from '@domain/sprites/SpriteRegistry'
import { ARTIFACT_KINDS, type EconomyRules } from '@domain/economy/Rules'
import { parseSnapshot, type SaveCatalog } from '@domain/save/Snapshot'
import { parseQuery, villageKind, withTestHook, type BootOptions, type VillageKind } from './query'
import { Session } from './session'
import { createStore } from './store'

export interface BootDeps {
  clock: Clock
  rng: () => number
  opts: BootOptions
  mode: Mode
  blendMs: number
  wind: WindSynth
  village: VillageKind
  session?: Session
  rules: EconomyRules
}

const WIND_GAIN = 0.12

export function makeDeps(mode: Mode, search = location.search): BootDeps {
  const parsed = withTestHook(parseQuery(search), window.__rvTest)
  const seed = parsed.seed ?? Math.floor(Math.random() * 1e9)
  const opts: BootOptions = { ...parsed, seed }
  let clock: Clock = parsed.at ? new FixedClock(parsed.at) : new RealClock()
  if (opts.speed > 1) {
    const start = parsed.at ? new FixedClock(parsed.at).now() : new Date()
    clock = new FastClock(start, opts.speed)
  }
  const catalog: SaveCatalog = {
    species: Object.keys(SPECIES),
    skins: Object.keys(ECONOMY.skins),
    kinds: ARTIFACT_KINDS,
    variants: Object.fromEntries(Object.entries(SPECIES).map(([id, sp]) => [id, allVariants(sp)])),
    relics: RELICS.map((r) => r.id),
  }
  let storage: Storage | undefined
  try {
    storage = window.localStorage
  } catch {
    storage = undefined // blocked storage (private mode, policy): the village just is not kept
  }
  const store = createStore(storage, window)
  // Only a wallpaper looks at the save here; play reads it once, in Session.initial().
  const village = villageKind(mode, parsed.spectate, () => {
    const raw = store.read()
    return raw !== null && parseSnapshot(raw, catalog) !== null
  })
  const session =
    village === 'spectator'
      ? undefined
      : new Session(
          village,
          store,
          catalog,
          { now: () => Date.now(), doc: document, win: window },
          ECONOMY,
        )
  return {
    village,
    session,
    rules: ECONOMY,
    clock,
    rng: mulberry32(seed),
    opts,
    mode,
    blendMs: 60000 / opts.speed,
    wind: new WindSynth(),
  }
}

export function createGame(deps: BootDeps, parent = 'game'): Phaser.Game {
  const wallpaper = deps.mode === 'wallpaper'
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#000000',
    pixelArt: true,
    autoFocus: false,
    audio: { noAudio: true },
    fps: wallpaper ? { target: 30, forceSetTimeOut: true } : { target: 60 },
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: '100%',
      height: '100%',
    },
    scene: [new VillageScene(deps)],
  })
}

/**
 * Wire visibility → PowerPolicy, and apply it once on the first frame (background-tab start).
 * READY and postBoot both fire before TimeStep.start(), where loop.sleep() is still a no-op;
 * the first PRE_STEP is the earliest point at which the loop can actually be put to sleep.
 */
export function bindPower(game: Phaser.Game, deps: BootDeps): void {
  const apply = bindPowerPolicy(game, deps.mode, deps.wind, WIND_GAIN, {
    doc: document,
    reducedMotion: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  })
  game.events.once(Phaser.Core.Events.PRE_STEP, apply)
}
