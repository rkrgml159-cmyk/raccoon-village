import Phaser from 'phaser'
import { NEED_ICON_KEY, type NeedKey } from '@domain/mind/Needs'
import { Emitter, type GameEvents } from '@domain/events'
import { computeDateContext, type DateContext, type Season } from '@domain/time/DateContext'
import { createResident, spriteStateOf, type Resident } from '@domain/resident/Resident'
import { profileFor, type Profile } from '@domain/resident/UtilityAI'
import {
  createVillageState,
  pet,
  startCarry,
  stepVillage,
  type SimEnv,
  type SimEvent,
  type VillageState,
} from '@domain/village/Simulation'
import { applyOffline } from '@domain/economy/Offline'
import { ARTIFACT_KINDS, type ArtifactKind, type EconomyRules } from '@domain/economy/Rules'
import {
  applyAction,
  decorReduce,
  menuItems,
  type ActionCtx,
  type DecorState,
  type DecorTap,
} from '@domain/homestead/DecorMenu'
import { slotX, stashX } from '@domain/homestead/Slots'
import { composeArtifact } from '@domain/homestead/ArtifactSprite'
import { sleeperSlots, stashShown } from '@domain/homestead/Homestead'
import type { Owner } from '@domain/save/Ownership'
import { followSnapshot, fromSnapshot, toSnapshot } from '@domain/save/Snapshot'
import type { SceneApi } from '@app/session'
import { RebuildGate } from '@domain/save/RebuildGate'
import { scriptFor, facesLeft, sitOffset } from '@domain/social/DuetScript'
import { DUET_TYPES, type DuetType } from '@domain/social/types'
import { BubbleQueue, BUBBLE_TTL, BUBBLE_TTL_SUBTITLED, type Bubble } from '@domain/speech/Bubbles'
import { subtitleFor } from '@domain/speech/Subtitles'
import { speak, type Mood } from '@domain/speech/Voice'
import { pickThought } from '@domain/speech/Thoughts'
import { bestBand, pickDreamy, pushRecent } from '@domain/speech/Recent'
import type { VillageInput } from '@domain/village/Village'
import { showcaseLayout } from '@domain/village/Showcase'
import { LANES, clampX, isPortrait, remapX, toScreen } from '@domain/village/Lanes'
import { resolveVariant } from '@domain/sprites/Palette'
import { SkyBlender, getSky } from '@domain/sky/SkyPalette'
import { actorTint } from '@domain/background/ForestPlan'
import type { BootDeps } from '@app/boot'
import { loadRegistry, animKey, defaultVariant, allVariants } from '@domain/sprites/SpriteRegistry'
import {
  ARTIFACT_SPRITES,
  BEHAVIOR_TRAITS,
  FOREST,
  PARTS,
  RELICS,
  RELIC_TEXT,
  RIGS,
  SKINS,
  SPECIES,
  STORY_TEXT,
  SUBTITLES,
  THOUGHTS,
  TILES,
  UI,
  UI_ICONS,
} from '@domain/sprites/catalog'
import { STATES } from '@domain/sprites/validateRig'
import { skinKey } from '@domain/skins/Skins'
import { isHushed } from '@domain/story/Hush'
import { bookLayout } from '@domain/story/BookLayout'
import { markSeen } from '@domain/story/Story'
import { settleAction, tickStory, type StoryEvent } from '@domain/story/StoryActions'
import { SpriteBank, lookKey } from '../sprites/SpriteBank'
import { SkyLayer } from '../sky/SkyLayer'
import { ForestLayer } from '../background/ForestLayer'
import { BubbleLayer } from '../ui/BubbleLayer'
import { ChapterCaption } from '../ui/ChapterCaption'
import { DecorLayer, decorIconKey, decorSlots, type DecorView } from '../ui/DecorLayer'
import { CarryIcons, HomesteadLayer, bufferTexture } from '../homestead/HomesteadLayer'
import { spriteScale } from '../spriteScale'
import {
  X_FALLBACK,
  joinerRange,
  makeVillage,
  storyClock,
  walkRange,
  withStory,
  type RangeCtx,
} from './villageSetup'

const RESIZE_DEBOUNCE_MS = 100
const FADE_IN_MS = 250
const SHEET_GAP_X = 1.2
const SHEET_GAP_Y = 1.3
const RESIDENT_SPECIES = 'raccoon'
/** `?sheet=skins`: 25 species x 8 skins in cells as big as the largest rig frame. */
const SKIN_SHEET = 'skins'
const SKIN_CELL: [number, number] = [48, 40]
/** `?sheet=artifacts`: every building picture (columns) in each season (rows). */
const ARTIFACT_SHEET = 'artifacts'
const SHEET_SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter']
/** Grid sheets: whole-pixel scale, cells as big as the largest picture. */
const isGridSheet = (sheet?: string): boolean => sheet === SKIN_SHEET || sheet === ARTIFACT_SHEET
const isSheet = (sheet?: string): boolean =>
  sheet !== undefined && (isGridSheet(sheet) || Object.hasOwn(SPECIES, sheet))
/** Above the forest's front layer (1,000,000), which would hide the lower cells. */
const SHEET_DEPTH = 1_500_000
const DEBUG_DEPTH = 10000
/** Untinted (day). */
const NO_TINT = 0xffffff
const DUET_PAIR_DX = 0.05
const DUET_COLUMNS = [0.2, 0.5, 0.8]
const MOOD_OF: Partial<Record<DuetType, Mood>> = {
  greet: 'greet',
  chat: 'chat',
  groom: 'soft',
  makeUp: 'greet',
  quarrel: 'upset',
}
/** Wallpaper auto-thought cadence, in real (not simulated) milliseconds. */
const WALLPAPER_THOUGHT_MS = 10 * 60 * 1000
/** A duet counts as "just happened" for thought selection for this long (sim ms). */
const AFTER_DUET_MS = 120_000
const fmt = (v: number): string => v.toFixed(1).replace(/^0/, '')
const VISIBLE_X = { portrait: [0.25, 0.75], landscape: [0.05, 0.95] } as const

export class VillageScene extends Phaser.Scene {
  readonly bus = new Emitter<GameEvents>()

  private residents: Resident[] = []
  private sprites: Phaser.GameObjects.Sprite[] = []
  private animKeys: string[] = []
  private walkRanges = new Map<string, readonly [number, number]>()
  private profiles = new Map<string, Profile>()
  private sim!: VillageState
  private env!: SimEnv
  private bubbles = new BubbleQueue()
  private bubbleLayer?: BubbleLayer
  /** Last thought lines per resident (window of 10), so a tapped resident does not repeat itself. */
  private recentThoughts = new Map<string, string[]>()
  private indexOf = new Map<string, number>()
  private flipLeft: boolean[] = []
  private offsets: number[] = []
  private positions: { x: number; y: number }[] = []
  private ctx!: DateContext
  private sky!: SkyLayer
  private forest!: ForestLayer
  private blender!: SkyBlender
  private bank!: SpriteBank
  private sheetSprites: Phaser.GameObjects.Image[] = []
  private debugText?: Phaser.GameObjects.Text
  private resizeTimer: ReturnType<typeof setTimeout> | null = null
  private ready = false
  private stillShown = false
  private laidOut = false
  /** Economy rules: set for saved, read-only and demo villages, never for the spectator one. */
  private rules?: EconomyRules
  private homestead?: HomesteadLayer
  private carryIcons?: CarryIcons
  private visible: readonly [number, number] = VISIBLE_X.landscape
  /** Skin set key per resident (same order as `sprites`). */
  private skinKeys: string[] = []
  private skinsSeen?: VillageState['home']['skins']
  /** `restart(snap)` already put the loaded village in `sim`; the next create keeps it. */
  private readonly rebuild = new RebuildGate()
  private decor: DecorState = { mode: 'off' }
  private decorLayer?: DecorLayer
  private caption?: ChapterCaption
  private owner?: Owner
  /** The story `window.__rv.story` was last built from (rebuilt only when it changes). */
  private rvStory?: VillageState['story']
  /** Night grey on resident sprites, and the sky bottom it was computed from. */
  private tint = NO_TINT
  private tintSky = ''

  constructor(private readonly deps: BootDeps) {
    super('village')
  }

  create(): void {
    const { deps } = this
    this.ready = false
    this.stillShown = false
    this.laidOut = false
    try {
      this.bank = new SpriteBank(this, loadRegistry({ rigs: RIGS, parts: PARTS, species: SPECIES }))
    } catch (e) {
      console.error('registry invalid', e)
      return
    }
    this.sheetSprites = []
    this.tint = NO_TINT
    this.tintSky = ''
    this.walkRanges.clear()
    this.profiles.clear()
    this.visible = this.isPortrait() ? VISIBLE_X.portrait : VISIBLE_X.landscape
    this.makeSim()
    // A kept village draws its own forest on every load; the spectator one follows the address.
    const seed = this.rules ? this.sim.home.seed : (deps.opts.seed ?? 0)

    this.ctx = computeDateContext(deps.clock.now())
    this.sky = new SkyLayer(this, seed)
    this.forest = new ForestLayer(this, FOREST, TILES, seed)
    this.blender = new SkyBlender(getSky(this.ctx.skyKey), deps.blendMs)
    for (const sp of new Set(this.residents.map((r) => r.species))) this.profileOf(sp)
    this.bubbles = new BubbleQueue()
    this.recentThoughts.clear()
    this.bubbleLayer = new BubbleLayer(this, this.bubbles)
    this.env = {
      phase: this.ctx.phase,
      speed: deps.opts.speed,
      walkRangeOf: (id) =>
        this.walkRanges.get(id) ?? (this.rules ? joinerRange(this.rangeCtx(), id) : X_FALLBACK),
      profileOf: (sp) => this.profileOf(sp),
      nocturnalOf: (sp) => SPECIES[sp].nocturnal ?? false,
      traitTable: BEHAVIOR_TRAITS,
    }
    this.sprites = []
    this.animKeys = []
    this.skinKeys = []
    this.flipLeft = []
    this.offsets = []
    this.positions = []
    this.indexOf = new Map()
    this.skinsSeen = this.sim.home.skins
    for (const r of this.residents) this.addSprite(r, false)
    if (this.rules) {
      this.homestead = new HomesteadLayer(this, ARTIFACT_SPRITES, this.rules, FOREST.palettes)
      this.carryIcons = new CarryIcons(this, UI_ICONS)
    }
    // Decor mode and the story only in a saved village (spec 7: not spectator, demo or wallpaper).
    this.decor = { mode: 'off' }
    if (this.storyLive) {
      this.decorLayer = new DecorLayer(this, UI_ICONS, (tap) => this.decorTap(tap))
      this.caption = new ChapterCaption(this)
      this.env.relics = RELICS
    }
    if (isSheet(deps.opts.sheet)) {
      for (const sprite of this.sprites) sprite.setVisible(false)
      if (deps.opts.sheet === SKIN_SHEET) this.buildSkinSheet()
      else if (deps.opts.sheet === ARTIFACT_SHEET) this.buildArtifactSheet()
      else this.buildSheet(deps.opts.sheet as string)
    }
    if (deps.opts.debug) {
      this.debugText = this.add
        .text(0, 0, '', { fontFamily: 'monospace', fontSize: '14px', color: '#ffffff' })
        .setOrigin(0, 0)
        .setDepth(DEBUG_DEPTH)
    }

    if (this.interactive && deps.mode === 'wallpaper') {
      this.time.addEvent({
        delay: WALLPAPER_THOUGHT_MS,
        loop: true,
        callback: () => this.autoThought(),
      })
    }

    const offSeason = this.bus.on('seasonChanged', ({ to }) => deps.wind.setSeason(to))
    deps.wind.setSeason(this.ctx.season)
    const offHome = this.bus.on('homeChanged', () => deps.session?.changed())

    this.applyLayout()
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.refreshContext(false) })

    const onResume = (): void => this.refreshContext(true)
    this.game.events.on(Phaser.Core.Events.RESUME, onResume)
    const onResize = (): void => {
      if (this.resizeTimer) clearTimeout(this.resizeTimer)
      this.resizeTimer = setTimeout(() => this.applyLayout(), RESIZE_DEBOUNCE_MS)
    }
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offSeason()
      this.bubbleLayer?.destroy()
      this.bubbleLayer = undefined
      this.forest.destroy()
      this.homestead?.destroy()
      this.carryIcons?.destroy()
      this.decorLayer?.destroy()
      this.decorLayer = undefined
      this.caption?.destroy()
      this.caption = undefined
      this.homestead = undefined
      this.carryIcons = undefined
      offHome()
      deps.session?.dispose()
      this.game.events.off(Phaser.Core.Events.RESUME, onResume)
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize)
      if (this.resizeTimer) clearTimeout(this.resizeTimer)
    })

    this.rvStory = undefined // a new __rv: its story is built on the next frame
    window.__rv = {
      ready: false,
      ctx: this.ctx,
      residents: this.residents,
      resident: this.residents[0],
      audio: deps.wind.state,
      duets: this.sim.duets,
      duetLog: this.sim.duetLog,
      bubbles: [],
      minds: deps.opts.debug ? this.sim.minds : undefined,
      positions: this.positions,
      village: deps.village,
      inventory: this.sim.home.inventory,
      artifacts: this.sim.home.artifacts,
      mode: this.decor.mode,
      hit: [],
      owner: this.owner,
      snapshot: () => toSnapshot(this.sim, this.visible, Date.now()),
    }
    // After makeSim (which read the store through session.initial()).
    deps.session?.attach(this.sceneApi())
  }

  update(_t: number, dt: number): void {
    const { deps } = this
    if (this.rebuild.pending) return // a restart is queued: sprites still belong to the old village
    const still = deps.opts.still || this.showcase || this.duetMode
    const sheet = this.sheetSprites.length > 0
    if (!sheet) this.syncResidentSprites()

    if (sheet) {
      this.blender.snapTo(getSky(this.ctx.skyKey))
      this.placeSheet()
    } else if (still) {
      this.blender.snapTo(getSky(this.ctx.skyKey))
      if (!this.stillShown) {
        this.residents.forEach((r, i) => {
          const cue = this.duetMode ? this.stillCue(i) : undefined
          this.sprites[i].anims.stop()
          this.sprites[i].setTexture(
            this.bank.textureKey(r.species, r.variant, cue?.anim ?? 'idle', 0, this.skinKeys[i]),
          )
          if (cue) {
            const partner = this.residents[i ^ 1]
            this.flipLeft[i] = facesLeft(cue.flip, r.x, partner.x, r.facing === 'left')
            this.offsets[i] =
              this.duetTypeOf(i >> 1) === 'sitTogether'
                ? sitOffset(r.x, partner.x, i % 2 === 0 ? 'a' : 'b')
                : cue.offsetX
          }
        })
        this.stillShown = true
      }
    } else {
      this.blender.update(dt)
      this.stepSim(dt)
    }

    this.syncTint()
    this.forest.render(this.ctx.season, this.blender.current)
    this.sky.setGroundY(this.forest.groundTop)
    this.sky.render(this.blender.current, this.ctx.moonPhase)
    if (!sheet) this.placeResidents()
    this.syncHomestead()
    this.syncDecor()
    this.updateDebug()
    const alive = this.syncBubbles()
    const caption = this.caption?.sync(this.time.now)

    if (window.__rv) {
      window.__rv.inventory = this.sim.home.inventory
      window.__rv.artifacts = this.sim.home.artifacts
      window.__rv.mode = this.decor.mode
      window.__rv.owner = this.owner
      window.__rv.ctx = this.ctx
      window.__rv.residents = this.residents
      window.__rv.resident = this.residents[0]
      window.__rv.audio = deps.wind.state
      window.__rv.duets = this.sim.duets
      if (deps.opts.debug) window.__rv.minds = this.sim.minds
      window.__rv.duetLog = this.sim.duetLog
      window.__rv.bubbles = alive
      const { story, hush } = this.sim
      if (story !== this.rvStory) {
        this.rvStory = story
        window.__rv.story = story && {
          chapter: story.chapter,
          relics: [...story.relics],
          unseen: story.unseen,
        }
      }
      window.__rv.caption = caption
      window.__rv.hush = hush?.id
      window.__rv.book = this.decor.mode === 'book' ? { pick: this.decor.pick } : undefined
      if (!this.ready) {
        this.ready = true
        window.__rv.ready = true
      }
    }
  }

  /** True when the sim runs live (no still/showcase/sheet/duet), i.e. bubbles make sense. */
  private get interactive(): boolean {
    const o = this.deps.opts
    return !o.still && !this.showcase && !this.duetMode && !isSheet(o.sheet)
  }

  /**
   * The village where the story runs: decor mode can be turned on (rules, saved, play mode, live).
   * Chapters, relic digs, hushes and chapter names happen only here.
   */
  private get storyLive(): boolean {
    const { deps } = this
    return (
      this.rules !== undefined &&
      deps.village === 'saved' &&
      deps.mode === 'play' &&
      this.interactive
    )
  }

  /** What the story did: a chapter shows its name, a found relic sparkles over its finder. */
  private handleStory(events: readonly StoryEvent[]): void {
    for (const ev of events) {
      if (ev.kind === 'chapter') this.caption?.show(STORY_TEXT.chapters[ev.to], this.time.now)
      else if (ev.kind === 'relic' && ev.by !== undefined) this.sparkle(ev.by)
    }
  }

  /**
   * A sparkle balloon over resident `id` (a relic was found), like the petting heart.
   * None during the hush: the relic is kept and saved without one.
   */
  private sparkle(id: string): void {
    if (this.sim.hush) return
    this.bubbles.push(
      { residentId: id, kind: 'icon', text: UI.icons.sparkle, ttlMs: BUBBLE_TTL.icon },
      this.time.now,
    )
  }

  /** One chapter step on the clock; a change shows and is saved. */
  private checkChapter(): void {
    const { state, events } = tickStory(this.sim, storyClock(this.deps.clock))
    if (events.length === 0) return
    this.setSim(state)
    this.handleStory(events)
    this.bus.emit('homeChanged', {})
  }

  private syncBubbles(): Bubble[] {
    const now = this.time.now
    const alive = this.bubbles.tick(now)
    this.bubbleLayer?.sync(
      alive,
      now,
      (id) => {
        const i = this.indexOf.get(id)
        if (i === undefined || this.residents[i]?.hidden) return undefined
        const sp = this.sprites[i]
        return { x: sp.x, y: sp.y, height: sp.displayHeight }
      },
      this.cameras.main.worldView,
    )
    return alive
  }

  /**
   * Tap on resident `i`: a thought as before; in a saved village outside decor mode also petting,
   * which shows a heart once the thought is gone and asks the session to save.
   */
  private tapResident(i: number, p: Phaser.Input.Pointer): void {
    if (this.rebuild.pending) return // a restart is queued: index i belongs to the old village
    // The decor button, row and slot marks lie over the residents; their taps are the layer's.
    if (this.decorLayer?.controlAt(p.x, p.y)) return
    const r = this.residents[i]
    if (r && this.decor.mode !== 'off') return this.decorTap({ t: 'resident', id: r.id })
    const shown = this.thinkAloud(i, true)
    if (!r || !this.rules || this.deps.village !== 'saved') return
    // pettedAt is real time, like savedAt (not the village clock, which ?at can fix).
    const { state, got } = pet(this.sim, r.id, Date.now(), this.rules)
    if (!got) return
    this.setSim(state)
    this.time.delayedCall(shown ? BUBBLE_TTL.thought : 0, () =>
      this.bubbles.push(
        { residentId: r.id, kind: 'icon', text: UI.icons.heart, ttlMs: BUBBLE_TTL.icon },
        this.time.now,
      ),
    )
    this.bus.emit('homeChanged', {})
  }

  /** Tap (or wallpaper timer) thought for resident `i`; `mark` appends the relation mark from ui.json. */
  private thinkAloud(i: number, mark: boolean): boolean {
    const r = this.residents[i]
    const mind = r ? this.sim.minds[r.id] : undefined
    if (!r || !mind) return false
    const band = bestBand(this.sim.relations.snapshot(), r.id)
    const last = [...this.sim.duetLog]
      .reverse()
      .find((d) => (d.a === r.id || d.b === r.id) && this.sim.simMs - d.at <= AFTER_DUET_MS)
    const recent = this.recentThoughts.get(r.id) ?? []
    const line = pickThought(
      {
        lastDuet: last?.type,
        needs: mind.needs,
        band,
        phase: this.ctx.phase,
        season: this.ctx.season,
        traits: mind.traits,
        species: r.species,
        // The sim does not track idle time per resident and no situation reads it yet.
        idleMs: 0,
      },
      THOUGHTS,
      recent,
      this.deps.rng,
    )
    if (line === null) return false
    const tail = mark && band ? UI.relationMarks[band] : ''
    const accepted = this.bubbles.push(
      {
        residentId: r.id,
        kind: 'thought',
        text: tail ? `${line} ${tail}` : line,
        ttlMs: BUBBLE_TTL.thought,
      },
      this.time.now,
    )
    if (accepted) this.recentThoughts.set(r.id, pushRecent(recent, line))
    return accepted
  }

  private autoThought(): void {
    const pick = pickDreamy(
      this.residents.map((r, i) => ({
        i,
        dreamer: this.sim.minds[r.id]?.traits.includes('dreamer') ?? false,
      })),
      this.deps.rng,
    )
    if (pick) this.thinkAloud(pick.i, false)
  }

  private stillCue(i: number): ReturnType<typeof scriptFor> {
    const type = this.duetTypeOf(i >> 1)
    return scriptFor(type, 0, i % 2 === 0 ? 'a' : 'b')
  }

  private duetTypeOf(pair: number): DuetType {
    const d = this.deps.opts.duet
    return d === 'all' || d === undefined ? DUET_TYPES[pair % DUET_TYPES.length] : d
  }

  private stepSim(dt: number): void {
    this.env.phase = this.ctx.phase
    const { state, events } = stepVillage(this.sim, dt, this.env, this.deps.rng)
    this.sim = state
    this.residents = state.residents
    const now = this.time.now
    for (const ev of events) this.handleEvent(ev, now)
    if (events.some((ev) => ev.kind === 'relic')) {
      // A found relic may turn the chapter (ten relics); either way it is saved now.
      const before = this.sim
      this.checkChapter()
      if (this.sim === before) this.bus.emit('homeChanged', {})
    }
    for (let i = 0; i < this.residents.length; i++) this.pose(i)
  }

  private handleEvent(ev: SimEvent, now: number): void {
    switch (ev.kind) {
      case 'state':
        this.bus.emit('residentStateChanged', { id: ev.id, state: ev.state })
        break
      case 'duetStart':
        this.bus.emit('duetStarted', { duet: ev.duet })
        break
      case 'duetEnd':
        this.bus.emit('duetEnded', { duet: ev.duet })
        break
      case 'speak': {
        const mood = MOOD_OF[ev.duet.type]
        const idx = this.indexOf.get(ev.id)
        if (!mood || idx === undefined) break
        const text = speak(SPECIES[this.residents[idx].species].voice, mood, this.deps.rng)
        const subtitle =
          this.rules && this.sim.story?.relics.includes('translator')
            ? subtitleFor(SUBTITLES, ev.duet, this.rules.subtitles.chance)
            : undefined
        this.bubbles.push(
          {
            residentId: ev.id,
            kind: 'speech',
            text,
            ttlMs: subtitle ? BUBBLE_TTL_SUBTITLED : BUBBLE_TTL.speech,
            ...(subtitle ? { subtitle } : {}),
          },
          now,
        )
        break
      }
      case 'icon': {
        const glyph = UI.icons[NEED_ICON_KEY[ev.icon as NeedKey] ?? ev.icon]
        if (glyph === undefined) break
        const b: Omit<Bubble, 'id' | 'bornMs'> = {
          residentId: ev.id,
          kind: 'icon',
          text: glyph,
          ttlMs: BUBBLE_TTL.icon,
        }
        this.bubbles.push(b, now)
        break
      }
      case 'relic':
        this.sparkle(ev.id)
        break
      default:
        break
    }
  }

  /** Picks the animation, facing and offset of resident `i` from its sim state. */
  private pose(i: number): void {
    const r = this.residents[i]
    let key: string
    let left = r.facing === 'left'
    let offset = 0
    const duet =
      r.state === 'duet' && r.duetId !== undefined
        ? this.sim.duets.find((d) => d.id === r.duetId)
        : undefined
    if (isHushed(this.sim, r)) {
      // Standing still for a newcomer: idle, facing it (the sim turned the head).
      key = animKey(r.species, r.variant, 'idle', this.skinKeys[i])
    } else if (duet) {
      const role = duet.a === r.id ? 'a' : 'b'
      const cue = scriptFor(duet.type, duet.step, role)
      key = animKey(r.species, r.variant, cue.anim, this.skinKeys[i])
      const partner = this.residents[this.indexOf.get(role === 'a' ? duet.b : duet.a) ?? i]
      left = facesLeft(cue.flip, r.x, partner.x, left)
      offset = duet.type === 'sitTogether' ? sitOffset(r.x, partner.x, role) : cue.offsetX
    } else {
      key = animKey(r.species, r.variant, spriteStateOf(r.state), this.skinKeys[i])
    }
    this.flipLeft[i] = left
    this.offsets[i] = offset
    if (key !== this.animKeys[i]) {
      this.sprites[i].play(key)
      this.animKeys[i] = key
    }
  }

  private buildSheet(id: string): void {
    const variant = defaultVariant(SPECIES[id])
    this.bank.ensure(id, variant, STATES)
    const rig = RIGS[SPECIES[id].rig]
    for (const state of STATES) {
      rig.frames[state].forEach((_f, index) => {
        const img = this.add
          .image(0, 0, this.bank.textureKey(id, variant, state, index))
          .setOrigin(0.5, 1)
          .setData('row', STATES.indexOf(state))
          .setData('col', index)
        this.sheetSprites.push(img)
      })
    }
  }

  /** Every species (columns) wearing each skin alone (rows), idle[0]: `?sheet=skins`. */
  private buildSkinSheet(): void {
    Object.keys(SPECIES).forEach((id, col) => {
      const variant = defaultVariant(SPECIES[id])
      Object.values(SKINS).forEach((def, row) => {
        const set = { [def.slot]: def.id }
        this.bank.ensure(id, variant, ['idle'], set)
        const img = this.add
          .image(0, 0, this.bank.textureKey(id, variant, 'idle', 0, skinKey(set)))
          .setOrigin(0.5, 1)
          .setData('row', row)
          .setData('col', col)
        this.sheetSprites.push(img)
      })
    })
  }

  /** Every building picture composed in each season's palette: `?sheet=artifacts`. */
  private buildArtifactSheet(): void {
    Object.keys(ARTIFACT_SPRITES).forEach((id, col) => {
      SHEET_SEASONS.forEach((season, row) => {
        const key = bufferTexture(this, `art:${id}:${season}`, () =>
          composeArtifact(ARTIFACT_SPRITES[id], FOREST.palettes[season]),
        )
        const img = this.add.image(0, 0, key).setOrigin(0.5, 1)
        this.sheetSprites.push(img.setData('row', row).setData('col', col))
      })
    })
  }

  private placeSheet(): void {
    const view = { width: this.scale.width, height: this.scale.height }
    const { sheet } = this.deps.opts
    const grid = isGridSheet(sheet)
    const arts = Object.values(ARTIFACT_SPRITES)
    const [fw, fh]: readonly number[] =
      sheet === SKIN_SHEET
        ? SKIN_CELL
        : sheet === ARTIFACT_SHEET
          ? [Math.max(...arts.map((a) => a.size[0])), Math.max(...arts.map((a) => a.size[1]))]
          : this.bank.frameSize(sheet ?? RESIDENT_SPECIES)
    const rows =
      sheet === SKIN_SHEET
        ? Object.keys(SKINS).length
        : sheet === ARTIFACT_SHEET
          ? SHEET_SEASONS.length
          : STATES.length
    // Shrink only when the rows would overflow the view (the nine-state sheet).
    let scale = Math.min(spriteScale(1, view), view.height / (rows * fh * SHEET_GAP_Y))
    if (grid) {
      const cols = sheet === SKIN_SHEET ? Object.keys(SPECIES).length : arts.length
      scale = Math.max(1, Math.floor(Math.min(scale, view.width / (cols * fw * SHEET_GAP_X))))
    }
    const dx = fw * scale * SHEET_GAP_X
    const dy = fh * scale * SHEET_GAP_Y
    const top = view.height / 2 - (dy * rows) / 2 + dy
    for (const img of this.sheetSprites) {
      const row = img.getData('row') as number
      const col = img.getData('col') as number
      const count = this.sheetSprites.filter((o) => o.getData('row') === row).length
      img
        .setScale(scale)
        .setPosition(view.width / 2 + (col - (count - 1) / 2) * dx, top + row * dy)
        .setDepth(SHEET_DEPTH)
    }
  }

  private placeResidents(): void {
    const view = { width: this.scale.width, height: this.scale.height }
    for (let i = 0; i < this.residents.length; i++) {
      const r = this.residents[i]
      const { px, py, scale } = toScreen(r.lane, r.x, view)
      const cam = this.cameras.main
      const pos = this.positions[i]
      // World to screen from scroll and zoom (valid from the first frame, unlike worldView).
      const fx = px + this.offsets[i] * view.width
      pos.x = (fx - cam.scrollX - cam.width / 2) * cam.zoom + cam.width / 2
      pos.y = (py - cam.scrollY - cam.height / 2) * cam.zoom + cam.height / 2
      this.sprites[i]
        .setPosition(px + this.offsets[i] * view.width, py)
        .setScale(spriteScale(scale, view) * r.scale)
        .setFlipX(this.flipLeft[i])
        .setDepth(r.lane * 1000 + py)
        .setVisible(!r.hidden)
    }
  }

  private get duetMode(): boolean {
    return this.deps.opts.duet !== undefined
  }

  private get showcase(): boolean {
    return this.deps.opts.species === 'all'
  }

  /** Residents are born inside the portrait visible range, so they need no remap afterwards. */
  private spawnRange(): readonly [number, number] {
    return this.isPortrait() ? VISIBLE_X.portrait : X_FALLBACK
  }

  private isPortrait(): boolean {
    return isPortrait(this.scale)
  }

  /** The village data: a restart's loaded village, the duet/showcase stills, or `makeVillage`. */
  private makeSim(): void {
    const seed = this.deps.opts.seed ?? 0
    let state: VillageState
    if (this.rebuild.take()) {
      state = this.sim
      this.rules = this.deps.rules
    } else if (this.duetMode || this.showcase) {
      state = createVillageState(
        this.duetMode ? this.duetResidents() : this.showcaseResidents(),
        seed,
      )
      this.rules = undefined
    } else {
      const made = makeVillage(this.deps, { visible: this.visible, input: this.villageInput() })
      state = made.state
      this.rules = made.rules
    }
    this.setSim(state)
  }

  private setSim(state: VillageState): void {
    this.sim = state
    this.residents = state.residents
  }

  private villageInput(): VillageInput {
    const { opts } = this.deps
    return {
      seed: opts.seed ?? 0,
      n: opts.n,
      species: SPECIES,
      variantsOf: (_id, sp) => allVariants(sp),
      bodyScaleOf: (id, v) => resolveVariant(SPECIES[id], v).bodyScale,
      halfWidthOf: (id, scale, lane) => {
        const view = { width: this.scale.width, height: this.scale.height }
        const display = spriteScale(LANES[lane].scale, view) * scale
        return ((this.bank.frameSize(id)[0] / 2) * display) / view.width
      },
      range: this.spawnRange(),
      spread: this.isPortrait(),
    }
  }

  private showcaseResidents(): Resident[] {
    const bodyScaleOf = (id: string, v: string): number => resolveVariant(SPECIES[id], v).bodyScale
    return showcaseLayout(SPECIES).map(({ id, lane, x }) => {
      const variant = defaultVariant(SPECIES[id])
      return createResident(id, x, {
        species: id,
        variant,
        lane,
        scale: SPECIES[id].scale * bodyScaleOf(id, variant),
      })
    })
  }

  /** Duet still mode: pairs of default raccoons, a left of b, three lanes by three columns. */
  private duetResidents(): Resident[] {
    const variant = defaultVariant(SPECIES[RESIDENT_SPECIES])
    const scale =
      SPECIES[RESIDENT_SPECIES].scale * resolveVariant(SPECIES[RESIDENT_SPECIES], variant).bodyScale
    const pairs = this.deps.opts.duet === 'all' ? DUET_TYPES.length : 1
    const out: Resident[] = []
    for (let p = 0; p < pairs; p++) {
      const lane = (pairs === 1 ? 1 : p % 3) as 0 | 1 | 2
      const cx = pairs === 1 ? 0.5 : DUET_COLUMNS[Math.floor(p / 3)]
      const init = { species: RESIDENT_SPECIES, variant, lane, scale }
      out.push(createResident(`d${p}a`, cx - DUET_PAIR_DX, init))
      out.push({ ...createResident(`d${p}b`, cx + DUET_PAIR_DX, init), facing: 'left' })
    }
    return out
  }

  private refreshContext(snap: boolean): void {
    const prev = this.ctx
    this.ctx = computeDateContext(this.deps.clock.now())
    if (this.ctx.phase !== prev.phase) {
      this.bus.emit('phaseChanged', { from: prev.phase, to: this.ctx.phase })
    }
    if (this.ctx.season !== prev.season) {
      this.bus.emit('seasonChanged', { from: prev.season, to: this.ctx.season })
    }
    if (snap || this.deps.opts.still) {
      this.blender.snapTo(getSky(this.ctx.skyKey))
    } else if (this.ctx.skyKey !== prev.skyKey) {
      this.blender.setTarget(getSky(this.ctx.skyKey))
    }
    // The clock waits while a chapter name shows, so the next one cannot replace it within 4 s.
    if (this.storyLive && !this.caption?.showing(this.time.now)) this.checkChapter()
  }

  private applyLayout(): void {
    const w = this.scale.width
    const h = this.scale.height
    const portrait = this.isPortrait()
    // Only a spectator spawn over the full width needs remapping; a loaded village is clamped.
    const remap = !this.laidOut && !portrait && this.deps.village === 'spectator'
    const visible = portrait ? VISIBLE_X.portrait : VISIBLE_X.landscape
    this.visible = visible
    if (this.rules) {
      this.env.rules = this.rules
      this.env.slotX = (i) => slotX(i, visible)
      this.env.stashX = stashX(visible)
    }
    this.residents = this.residents.map((r) => {
      const range = this.rangeFor(r.species, r.lane, r.scale)
      this.walkRanges.set(r.id, range)
      if (this.showcase || this.duetMode) return r
      const x = remap ? remapX(r.x, X_FALLBACK, range) : clampX(r.x, range)
      return { ...r, x }
    })
    this.laidOut = true
    if (this.sim) this.sim.residents = this.residents
    const cam = this.cameras.main
    // Portrait: zoom 2 centred on x 0.5 so lane x 0.25..0.75 fills the width.
    cam.setZoom(portrait ? 2 : 1)
    const cy = portrait ? h * 0.6 : h / 2
    cam.centerOn(w / 2, cy)
    const vw = w / cam.zoom
    const vh = h / cam.zoom
    const viewRect = { x: w / 2 - vw / 2, y: cy - vh / 2, width: vw, height: vh }
    this.sky.resize(w, h, viewRect)
    this.forest.resize(w, h, viewRect)
  }

  private rangeCtx(): RangeCtx {
    return {
      view: { width: this.scale.width, height: this.scale.height },
      visible: this.visible,
      frameWidth: (species) => this.bank.frameSize(species)[0],
      homestead: this.rules !== undefined,
    }
  }

  private rangeFor(species: string, lane: 0 | 1 | 2, scale: number): readonly [number, number] {
    return walkRange(this.rangeCtx(), species, lane, scale)
  }

  private profileOf(species: string): Profile {
    let p = this.profiles.get(species)
    if (!p) {
      p = profileFor(SPECIES[species])
      this.profiles.set(species, p)
    }
    return p
  }

  /** Sprite for resident `r` at the end of the lists; `fade`: a newcomer (invite) fades in. */
  private addSprite(r: Resident, fade: boolean): void {
    const i = this.sprites.length
    const set = this.sim.home.skins[r.id]
    const skin = skinKey(set)
    this.bank.ensure(r.species, r.variant, STATES, set)
    const sprite = this.add
      .sprite(0, 0, this.bank.textureKey(r.species, r.variant, 'idle', 0, skin))
      .setOrigin(0.5, 1)
      .setTint(this.tint)
    this.sprites.push(sprite)
    this.skinKeys.push(skin)
    this.animKeys.push('')
    this.flipLeft.push(r.facing === 'left')
    this.offsets.push(0)
    this.positions.push({ x: 0, y: 0 })
    this.indexOf.set(r.id, i)
    if (this.interactive && this.deps.mode === 'play') {
      sprite.setInteractive({ useHandCursor: true })
      sprite.on('pointerup', (p: Phaser.Input.Pointer) => this.tapResident(i, p))
    }
    if (!fade) return
    sprite.setAlpha(0)
    this.tweens.add({ targets: sprite, alpha: 1, duration: FADE_IN_MS })
    this.bubbles.push(
      { residentId: r.id, kind: 'icon', text: UI.icons.question, ttlMs: BUBBLE_TTL.icon },
      this.time.now,
    )
  }

  /** Follows the village: sprites for invited residents, new looks when skins change. */
  private syncResidentSprites(): void {
    while (this.sprites.length < this.residents.length) {
      const r = this.residents[this.sprites.length]
      this.walkRanges.set(r.id, this.rangeFor(r.species, r.lane, r.scale))
      this.addSprite(r, true)
    }
    const skins = this.sim.home.skins
    if (skins === this.skinsSeen) return
    this.skinsSeen = skins
    const worn = new Set<string>()
    this.residents.forEach((r, i) => {
      const set = skins[r.id]
      const skin = skinKey(set)
      worn.add(lookKey(r.species, r.variant, skin))
      if (skin === this.skinKeys[i]) return
      this.bank.ensure(r.species, r.variant, STATES, set)
      this.skinKeys[i] = skin
      this.animKeys[i] = ''
      this.pose(i)
    })
    this.stillShown = false
    // Only after every sprite plays its new look, so no sprite is left on a freed texture.
    this.bank.releaseUnused(worn)
  }

  /** Night grey for residents (sheet pictures stay untinted); recomputed when the sky moves. */
  private syncTint(): void {
    const sky = this.blender.current
    if (sky.bottom === this.tintSky) return
    this.tintSky = sky.bottom
    const tint = actorTint(sky)
    if (tint === this.tint) return
    this.tint = tint
    for (const sprite of this.sprites) sprite.setTint(tint)
  }

  /** Buildings, stash and carried loads; nothing without rules (the spectator village). */
  private syncHomestead(): void {
    if (!this.homestead) return
    const { home } = this.sim
    this.homestead.sync({
      home,
      visible: this.visible,
      view: { width: this.scale.width, height: this.scale.height },
      season: this.ctx.season,
      phase: this.ctx.phase,
      sleepers: sleeperSlots(this.residents),
      stash: stashShown(home.inventory, this.residents),
      sleepy: UI.icons.sleepy,
      tint: this.tint,
      portrait: this.isPortrait(),
    })
    this.carryIcons?.sync(this.residents, (i) => this.sprites[i], this.tint)
  }

  private actionCtx(rules: EconomyRules): ActionCtx {
    return { rules, join: this.villageInput(), env: this.env, skins: SKINS }
  }

  /** A decor tap: the menu reducer, then the action on the village (saved when it changed). */
  private decorTap(tap: DecorTap): void {
    if (!this.rules) return
    const ctx = this.actionCtx(this.rules)
    const { state, action } = decorReduce(this.decor, tap, menuItems(this.decor, this.sim, ctx))
    this.decor = state
    if (!action) return
    const prev = this.sim
    const next = applyAction(prev, action, ctx)
    if (next === prev) return
    if (this.storyLive) {
      const settled = settleAction(prev, next, action, storyClock(this.deps.clock), {
        rules: this.rules,
        relics: RELICS,
        slotX: this.env.slotX,
      })
      this.setSim(settled.state)
      this.handleStory(settled.events)
    } else this.setSim(next)
    this.bus.emit('homeChanged', {})
  }

  /** Button, slot marks, counters and menu row; their boxes go to `__rv.hit`. */
  private syncDecor(): void {
    const { decorLayer: layer, homestead, rules } = this
    if (!layer || !homestead || !rules) return
    // Another tab took the save: no button, and decor mode ends.
    const enabled = this.owner?.decor ?? true
    if (!enabled) this.decor = { mode: 'off' }
    // While the codex is open, a relic found meanwhile is seen at once (spec 8).
    if (this.decor.mode === 'book') {
      const seen = markSeen(this.sim)
      if (seen !== this.sim) {
        this.setSim(seen)
        this.bus.emit('homeChanged', {})
      }
    }
    const isKind = (k: string): k is ArtifactKind =>
      (ARTIFACT_KINDS as readonly string[]).includes(k)
    const hit = layer.sync({
      state: this.decor,
      items: menuItems(this.decor, this.sim, this.actionCtx(rules)),
      inventory: this.sim.home.inventory,
      slots: decorSlots(this, this.sim.home, this.visible, (at) => homestead.boundsOf(at)),
      enabled,
      iconKeyOf: (key) =>
        decorIconKey(this, key, {
          art: (k) =>
            isKind(k)
              ? homestead.texture(rules.artifacts[k].sprites[0], this.ctx.season)
              : undefined,
          skins: SKINS,
          icons: UI_ICONS,
        }),
      book: this.bookView(),
    })
    if (window.__rv) window.__rv.hit = hit
  }

  /** The codex for the decor screen: only where the story runs; its contents while it is open. */
  private bookView(): DecorView['book'] {
    const { story } = this.sim
    if (!this.storyLive || !story) return undefined
    const d = this.decor
    if (d.mode !== 'book') return { unseen: story.unseen > 0 }
    const found = new Set(story.relics)
    const view = { width: this.scale.width, height: this.scale.height }
    return {
      unseen: story.unseen > 0,
      open: {
        layout: bookLayout(
          view,
          RELICS.map((r) => r.id),
          found,
        ),
        chapter: STORY_TEXT.chapters[story.chapter],
        text: d.pick === undefined ? undefined : RELIC_TEXT[d.pick],
        found,
      },
    }
  }

  /** What the session drives: save, follow another tab, time-away reward, owner flags. */
  private sceneApi(): SceneApi {
    return {
      snapshot: (savedAt) => toSnapshot(this.sim, this.visible, savedAt),
      restart: (snap) => {
        // The same village, newer: follow it in place so nobody jumps back to the saved spot.
        // New residents get sprites in syncResidentSprites, buildings in HomesteadLayer.sync.
        const followed = this.rebuild.pending ? null : followSnapshot(this.sim, snap, this.visible)
        if (followed) return this.setSim(withStory(this.deps, followed))
        // The state changes now, so a reward or save right after this call sees the new village.
        this.setSim(withStory(this.deps, fromSnapshot(snap, this.visible)))
        if (!this.rebuild.request()) return // one restart is already queued; it will build this newer village
        this.scene.restart()
      },
      reward: (elapsedMs) => {
        if (!this.rules) return
        const { state, reward } = applyOffline(this.sim, elapsedMs, this.rules, this.deps.rng)
        this.setSim(startCarry(state, reward, this.env, this.rules))
      },
      setOwner: (o) => {
        this.owner = o
      },
    }
  }

  private updateDebug(): void {
    if (!this.debugText) return
    const cam = this.cameras.main
    const { skyKey, hour, minute } = this.ctx
    const hh = String(hour).padStart(2, '0')
    const mm = String(minute).padStart(2, '0')
    const lines = [`${skyKey} ${hh}:${mm} ${this.residents[0]?.state ?? ''}`]
    for (const r of this.residents) {
      const m = this.sim.minds[r.id]
      const n = m.needs
      let line = `${r.id} H${fmt(n.hunger)} S${fmt(n.sleepy)} B${fmt(n.bored)} L${fmt(n.lonely)} ${m.traits.join('/')}`
      const d = r.duetId === undefined ? undefined : this.sim.duets.find((x) => x.id === r.duetId)
      if (d) line += ` [${d.type} ${((d.durationMs - d.t) / 1000).toFixed(1)}s]`
      lines.push(line)
    }
    this.debugText
      .setText(lines.join('\n'))
      .setScale(1 / cam.zoom)
      .setPosition(cam.worldView.x + 4 / cam.zoom, cam.worldView.y + 4 / cam.zoom)
  }
}
