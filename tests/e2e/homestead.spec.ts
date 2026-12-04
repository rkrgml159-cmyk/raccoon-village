import { test, expect, type Page } from '@playwright/test'
import economy from '../../data/economy.json' with { type: 'json' }
import ui from '../../data/ui.json' with { type: 'json' }

const ROOT = '/raccoon-village/'
const AT = '2026-04-10T12:00'
const KEY = 'rv.village'
const BAD_KEY = 'rv.village.bad'
const HOUR = 3_600_000
/** A spectator page of the same origin: it never writes, so storage can be set from it. */
const NEUTRAL = `${ROOT}?seed=1&n=1&still=1`
const DEMO = `${ROOT}?demo=full&seed=1&at=${AT}`

const START = economy.start
const DEN_COST = economy.artifacts.den.cost[0]
const INVITE_COST = economy.invite.base

type Snap = ReturnType<NonNullable<Window['__rv']>['snapshot']>

function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(String(e)))
  return errors
}

async function open(page: Page, url: string): Promise<void> {
  await page.goto(url)
  await page.waitForFunction(() => window.__rv?.ready)
}

/**
 * A saved village at a fixed clock. The address cannot set the clock of a saved village
 * (that would make it a spectator), so the test page sets the test-only hook instead.
 */
async function openAt(page: Page, url: string): Promise<void> {
  await page.addInitScript((at) => {
    window.__rvTest = { at }
  }, AT)
  await open(page, url)
}

const stored = (page: Page): Promise<string | null> =>
  page.evaluate((k) => localStorage.getItem(k), KEY)

/** Puts `raw` in the save before the village page loads. */
async function putSave(page: Page, raw: string): Promise<void> {
  await open(page, NEUTRAL)
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, raw] as const)
}

/** The demo village (12 residents, every building kind) as a save made `agoMs` ago. */
async function demoSave(page: Page, agoMs = 0): Promise<string> {
  await open(page, DEMO)
  const snap = await page.evaluate(() => window.__rv!.snapshot())
  return JSON.stringify({ ...snap, savedAt: Date.now() - agoMs })
}

/** A new saved village with `inv` added to its stock, loaded at `/`. */
async function richVillage(page: Page, inv: Partial<Snap['inventory']>): Promise<void> {
  await openAt(page, ROOT)
  const snap = await page.evaluate(() => window.__rv!.snapshot())
  await putSave(page, JSON.stringify({ ...snap, inventory: { ...snap.inventory, ...inv } }))
  await openAt(page, ROOT)
}

const mode = (page: Page): Promise<string | undefined> => page.evaluate(() => window.__rv?.mode)
const hitKeys = (page: Page): Promise<string[]> =>
  page.evaluate(() => window.__rv?.hit.map((h) => h.key) ?? [])
const inventory = (page: Page): Promise<Snap['inventory']> =>
  page.evaluate(() => ({ ...window.__rv!.inventory }))

/** Makes the page look hidden and tells it, then sends pagehide: every save path of a tab. */
async function hideAndLeave(page: Page): Promise<void> {
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('pagehide'))
  })
  await page.waitForTimeout(200)
}

/** Makes the page look hidden (or shown again) and tells it, without pagehide. */
async function setHidden(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
    const state = h ? 'hidden' : 'visible'
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

const artifactCount = (page: Page): Promise<number> =>
  page.evaluate(() => window.__rv?.artifacts.length ?? -1)

/** Clicks the middle of the `__rv.hit` box `key` once it is there. */
async function tap(page: Page, key: string): Promise<void> {
  await expect.poll(() => hitKeys(page)).toContain(key)
  const b = await page.evaluate((k) => window.__rv!.hit.find((h) => h.key === k)!, key)
  await page.mouse.click(b.x + b.w / 2, b.y + b.h / 2)
}

/**
 * Taps a slot or building until `want` is the mode. A resident drawn over a building takes the
 * tap first (that opens its skin row); from there a building tap opens the building row.
 */
async function tapWorld(page: Page, key: string, want: string): Promise<void> {
  await expect(async () => {
    await tap(page, key)
    await expect.poll(() => mode(page), { timeout: 500 }).toBe(want)
  }).toPass({ timeout: 40_000 })
}

/** An empty-slot mark takes the tap even with a resident under it (one starts on slot 1:2). */
async function tapSlot(page: Page, key: string): Promise<void> {
  await tap(page, key)
  await expect.poll(() => mode(page)).toBe('build')
}

/**
 * Clicks on the upper body of resident `i` (positions are feet). A lane-1 raccoon is over 80 px
 * tall on both screens; 64 px up is above a slot mark (48 px) it may stand on.
 */
async function clickResident(page: Page, i = 0): Promise<void> {
  const p = await page.evaluate((n) => window.__rv!.positions[n], i)
  await page.mouse.click(p.x, p.y - 64)
}

/** In decor mode, taps resident 0 until its skin row is open. */
async function openResident(page: Page): Promise<void> {
  await expect(async () => {
    if ((await mode(page)) === 'off') await tap(page, 'button')
    await clickResident(page)
    await expect.poll(() => mode(page), { timeout: 500 }).toBe('resident')
  }).toPass({ timeout: 40_000 })
}

const allTouchable = (page: Page): Promise<boolean> =>
  page.evaluate(() => window.__rv!.hit.every((h) => h.w >= 44 && h.h >= 44))

test('a new village: one raccoon, the starting stock and the decor button', async ({ page }) => {
  const errors = watchErrors(page)
  await openAt(page, ROOT)
  const rv = await page.evaluate(() => ({
    village: window.__rv!.village,
    species: window.__rv!.residents.map((r) => r.species),
    acorn: window.__rv!.inventory.acorn,
  }))
  expect(rv).toEqual({ village: 'saved', species: ['raccoon'], acorn: START.acorn })
  await expect.poll(() => hitKeys(page)).toContain('button')
  expect(errors).toEqual([])
})

test('a den built in decor mode is kept after a reload', async ({ page }) => {
  await openAt(page, ROOT)
  await tap(page, 'button')
  await tapSlot(page, 'slot:1:2')
  await tap(page, 'item:den')
  await expect.poll(() => page.evaluate(() => window.__rv!.artifacts.length)).toBe(1)
  expect((await inventory(page)).acorn).toBe(START.acorn - DEN_COST)
  await page.reload()
  await page.waitForFunction(() => window.__rv?.ready)
  const after = await page.evaluate(() => ({
    kinds: window.__rv!.artifacts.map((a) => `${a.kind}@${a.lane}:${a.i}`),
    acorn: window.__rv!.inventory.acorn,
  }))
  expect(after).toEqual({ kinds: ['den@1:2'], acorn: START.acorn - DEN_COST })
})

test('two quick taps on the den item build one den', async ({ page }) => {
  // The start stock pays for two dens, so a second build would go through if it were let.
  expect(START.acorn).toBeGreaterThanOrEqual(2 * DEN_COST)
  await openAt(page, ROOT)
  await tap(page, 'button')
  await tapSlot(page, 'slot:1:2')
  await expect.poll(() => hitKeys(page)).toContain('item:den')
  const b = await page.evaluate(() => window.__rv!.hit.find((h) => h.key === 'item:den')!)
  await page.mouse.click(b.x + b.w / 2, b.y + b.h / 2)
  await page.mouse.click(b.x + b.w / 2, b.y + b.h / 2)
  await page.waitForTimeout(500)
  const dens = await page.evaluate(
    () => window.__rv!.artifacts.filter((a) => a.kind === 'den').length,
  )
  expect(dens).toBe(1)
  const { acorn } = await inventory(page)
  expect(acorn).toBe(START.acorn - DEN_COST)
  expect(acorn).toBeGreaterThanOrEqual(0)
})

test('two taps on the den item inside one frame build one den', async ({ page }) => {
  await openAt(page, ROOT)
  await tap(page, 'button')
  await tapSlot(page, 'slot:1:2')
  await expect.poll(() => hitKeys(page)).toContain('item:den')
  // Phaser handles a mouse event as it comes; the hit boxes only move on the next frame. Both
  // pairs, sent in one task, reach the row while it still shows the den item.
  const shown = await page.evaluate(() => {
    const b = window.__rv!.hit.find((h) => h.key === 'item:den')!
    const canvas = document.querySelector('canvas')!
    const at = { clientX: b.x + b.w / 2, clientY: b.y + b.h / 2, bubbles: true, button: 0 }
    for (let n = 0; n < 2; n++) {
      canvas.dispatchEvent(new MouseEvent('mousedown', { ...at, buttons: 1 }))
      canvas.dispatchEvent(new MouseEvent('mouseup', { ...at, buttons: 0 }))
    }
    // Still the same frame: the boxes have not been laid out again.
    return window.__rv!.hit.some((h) => h.key === 'item:den')
  })
  expect(shown).toBe(true)
  await expect.poll(() => page.evaluate(() => window.__rv!.artifacts.length)).toBe(1)
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => window.__rv!.artifacts.length)).toBe(1)
  const { acorn } = await inventory(page)
  expect(acorn).toBe(START.acorn - DEN_COST)
  expect(acorn).toBeGreaterThanOrEqual(0)
})

test('two hours away: more stock and carriers who finish', async ({ page }) => {
  test.setTimeout(150_000)
  const raw = await demoSave(page, 2 * HOUR)
  const before = (JSON.parse(raw) as Snap).inventory.acorn
  await putSave(page, raw)
  await openAt(page, ROOT)
  expect((await inventory(page)).acorn).toBeGreaterThan(before)
  const carrying = (): Promise<number> =>
    page.evaluate(() => window.__rv!.residents.filter((r) => r.state === 'carry').length)
  await expect.poll(carrying, { timeout: 3_000 }).toBeGreaterThan(0)
  // A carry lasts `carry.ms` of frame time; a headless page runs frames slower than the clock.
  await expect.poll(carrying, { timeout: 5 * economy.carry.ms }).toBe(0)
})

test('a broken save: a new village, the text kept aside, no console error', async ({ page }) => {
  await putSave(page, '{broken')
  const errors = watchErrors(page)
  await openAt(page, ROOT)
  expect(await page.evaluate(() => window.__rv!.residents.length)).toBe(1)
  expect(await page.evaluate((k) => localStorage.getItem(k), BAD_KEY)).toBe('{broken')
  expect(errors).toEqual([])
})

test('storage that throws on write: the village still starts', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError')
    }
  })
  const errors = watchErrors(page)
  await openAt(page, ROOT)
  expect(await page.evaluate(() => window.__rv!.village)).toBe('saved')
  expect(errors).toEqual([])
})

test('wallpaper with a save: read-only, buildings shown, save untouched', async ({ page }) => {
  const raw = await demoSave(page)
  await putSave(page, raw)
  await openAt(page, `${ROOT}w/`)
  expect(await page.evaluate(() => window.__rv!.village)).toBe('readonly')
  expect(await page.evaluate(() => window.__rv!.artifacts.length)).toBeGreaterThan(0)
  await page.waitForTimeout(3_000)
  await hideAndLeave(page)
  expect(await hitKeys(page)).not.toContain('button')
  expect(await stored(page)).toBe(raw)
})

test('wallpaper without a save: the spectator village', async ({ page }) => {
  await openAt(page, `${ROOT}w/`)
  expect(await page.evaluate(() => window.__rv!.residents.length)).toBe(12)
  expect(await stored(page)).toBeNull()
})

test('spectator parameters never write the save', async ({ page }) => {
  const visit = async (): Promise<void> => {
    await open(page, `${ROOT}?seed=5&n=12`)
    await page.waitForTimeout(3_000)
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
    await page.waitForTimeout(200)
    expect(await hitKeys(page)).not.toContain('button')
  }
  await visit()
  expect(await stored(page)).toBeNull()
  const raw = await demoSave(page)
  await putSave(page, raw)
  await visit()
  expect(await stored(page)).toBe(raw)
})

test('decor rows are touch sized; the button and Esc close them', async ({ page }) => {
  await openAt(page, ROOT)
  await tap(page, 'button')
  await tapSlot(page, 'slot:1:2')
  await expect.poll(() => hitKeys(page)).toContain('item:den')
  expect(await allTouchable(page)).toBe(true)
  // The button leaves decor mode at once, even with a row open.
  await tap(page, 'button')
  await expect.poll(() => mode(page)).toBe('off')

  // Skin row before any den: with a den the resident may sleep inside it, out of reach.
  await openResident(page)
  await expect.poll(() => hitKeys(page)).toContain('item:flower')
  expect(await allTouchable(page)).toBe(true)
  await page.keyboard.press('Escape')
  await expect.poll(() => mode(page)).toBe('on')
  await page.keyboard.press('Escape')
  await expect.poll(() => mode(page)).toBe('off')

  // The resident starts in front of slot 1:2; a den there is mostly hidden behind it.
  await tap(page, 'button')
  await tapSlot(page, 'slot:1:0')
  await tap(page, 'item:den')
  await expect.poll(() => mode(page)).toBe('on')
  await tapWorld(page, 'artifact:1:0', 'artifact')
  await expect.poll(() => hitKeys(page)).toContain('item:move')
  expect(await allTouchable(page)).toBe(true)
})

test('the menu row and the button never cover a slot or a building', async ({ page }) => {
  await openAt(page, ROOT)
  await tap(page, 'button')
  await tapSlot(page, 'slot:2:2')
  await expect.poll(() => hitKeys(page)).toContain('item:den')
  const hit = await page.evaluate(() => window.__rv!.hit.map((h) => ({ ...h })))
  type B = (typeof hit)[number]
  const overlap = (a: B, b: B): boolean =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  const items = hit.filter((h) => h.key.startsWith('item:'))
  const world = hit.filter((h) => h.key.startsWith('slot:') || h.key.startsWith('artifact:'))
  const button = hit.find((h) => h.key === 'button')!
  expect(items.length).toBeGreaterThan(0)
  expect(world.length).toBe(15)
  for (const i of items)
    for (const w of world) expect(overlap(i, w), `${i.key} ${w.key}`).toBe(false)
  for (const w of world) expect(overlap(button, w), w.key).toBe(false)
  const corner = world.find((h) => h.key === 'slot:2:4')!
  expect(corner.w).toBeGreaterThanOrEqual(48)
  expect(corner.h).toBeGreaterThanOrEqual(48)
})

test('petting gives one heart, a second tap right after gives none', async ({ page }) => {
  await openAt(page, ROOT)
  const heart = async (): Promise<number> => (await inventory(page)).heart
  expect(await heart()).toBe(START.heart)
  await expect(async () => {
    await clickResident(page)
    await expect.poll(heart, { timeout: 500 }).toBe(START.heart + 1)
  }).toPass({ timeout: 30_000 })
  await clickResident(page)
  await page.waitForTimeout(500)
  expect(await heart()).toBe(START.heart + 1)
})

test('skins: wear, swap and take off with no console error', async ({ page }) => {
  const { flower, sunglasses } = economy.skins
  await richVillage(page, { glint: flower + sunglasses })
  const errors = watchErrors(page)
  const head = (): Promise<string | undefined> =>
    page.evaluate(() => window.__rv!.snapshot().residents[0].skins.head)
  await tap(page, 'button')
  for (const [skin, want] of [
    ['flower', 'flower'],
    ['sunglasses', 'sunglasses'],
    ['sunglasses', undefined],
  ] as const) {
    await openResident(page)
    await tap(page, `item:${skin}`)
    await expect.poll(head).toBe(want)
  }
  expect((await inventory(page)).glint).toBe(0)
  // The scene keeps drawing: a mode change only reaches __rv on a completed frame.
  await page.keyboard.press('Escape')
  await expect.poll(() => mode(page)).toBe('off')
  expect(await page.evaluate(() => window.__rv!.residents[0].hidden ?? false)).toBe(false)
  expect(errors).toEqual([])
})

test('an invite brings a newcomer with a question mark', async ({ page }) => {
  await richVillage(page, { heart: INVITE_COST })
  await tap(page, 'button')
  await tapSlot(page, 'slot:1:0')
  await tap(page, 'item:den')
  await tapWorld(page, 'artifact:1:0', 'artifact')
  await tap(page, 'item:invite')
  await expect.poll(() => page.evaluate(() => window.__rv!.residents.length)).toBe(2)
  expect((await inventory(page)).heart).toBe(0)
  await expect
    .poll(
      () =>
        page.evaluate((q) => {
          const rv = window.__rv!
          const id = rv.residents[1].id
          return rv.bubbles.some((b) => b.residentId === id && b.text === q)
        }, ui.icons.question),
      { intervals: [50] },
    )
    .toBe(true)
})

test('two tabs: the one that saved last keeps the button', async ({ page, context }) => {
  await openAt(page, ROOT)
  await expect.poll(() => hitKeys(page)).toContain('button')
  const b = await context.newPage()
  await openAt(b, ROOT)
  await tap(b, 'button')
  await tapSlot(b, 'slot:1:2')
  await tap(b, 'item:den')
  await expect.poll(() => b.evaluate(() => window.__rv!.artifacts.length)).toBe(1)
  await expect.poll(() => hitKeys(page)).not.toContain('button')
  const raw = await stored(page)
  await page.waitForTimeout(3_000)
  expect(await hitKeys(page)).not.toContain('button')
  // A tab that lost the save must not write its old village back when it hides or closes.
  await hideAndLeave(page)
  expect(await stored(page)).toBe(raw)
})

test('a tab shown again follows the village another tab built', async ({ page, context }) => {
  const errors = watchErrors(page)
  await openAt(page, ROOT)
  await hideAndLeave(page)
  const b = await context.newPage()
  await openAt(b, ROOT)
  await tap(b, 'button')
  await tapSlot(b, 'slot:1:2')
  await tap(b, 'item:den')
  await expect.poll(() => b.evaluate(() => window.__rv!.artifacts.length)).toBe(1)
  await expect.poll(async () => (JSON.parse((await stored(b))!) as Snap).artifacts.length).toBe(1)
  expect(await artifactCount(page)).toBe(0)
  await setHidden(page, false)
  await expect.poll(() => artifactCount(page)).toBe(1)
  // B's stock, give or take a forage acorn found since.
  expect((await inventory(page)).acorn).toBeGreaterThanOrEqual(START.acorn - DEN_COST)
  expect((await inventory(page)).acorn).toBeLessThan(START.acorn)
  expect(errors).toEqual([])
})

test('the wallpaper follows the play tab, once, after saves made while hidden', async ({
  page,
  context,
}) => {
  await openAt(page, ROOT)
  await expect.poll(() => stored(page)).not.toBeNull()
  const w = await context.newPage()
  const errors = watchErrors(w)
  await openAt(w, `${ROOT}w/`)
  expect(await w.evaluate(() => window.__rv!.village)).toBe('readonly')
  expect(await artifactCount(w)).toBe(0)
  await setHidden(w, true)
  await tap(page, 'button')
  await tapSlot(page, 'slot:1:2')
  await tap(page, 'item:den')
  await expect.poll(() => artifactCount(page)).toBe(1)
  // More saves while the wallpaper is hidden: each hide and show of the play tab writes.
  const saves: string[] = []
  for (let k = 0; k < 3; k++) {
    await setHidden(page, true)
    await setHidden(page, false)
    saves.push((await stored(page))!)
  }
  expect(new Set(saves).size).toBe(3)
  expect(await artifactCount(w)).toBe(0)
  await setHidden(w, false)
  await expect.poll(() => artifactCount(w)).toBe(1)
  expect(await w.evaluate(() => window.__rv!.village)).toBe('readonly')
  expect(errors).toEqual([])
})

test('the wallpaper follows a save in place: no rebuild, residents only walk', async ({
  page,
  context,
}) => {
  await openAt(page, ROOT)
  await expect.poll(() => stored(page)).not.toBeNull()
  const w = await context.newPage()
  const errors = watchErrors(w)
  await openAt(w, `${ROOT}w/`)
  expect(await artifactCount(w)).toBe(0)
  // A rebuild replaces window.__rv, so a mark left on it tells whether the scene restarted.
  const mark = (): Promise<boolean> =>
    w.evaluate(() => (window.__rv as unknown as { mark?: boolean }).mark === true)
  await w.evaluate(() => ((window.__rv as unknown as { mark?: boolean }).mark = true))
  const xs = (): Promise<number[]> => w.evaluate(() => window.__rv!.residents.map((r) => r.x))
  const before = await xs()
  const t0 = Date.now()
  await tap(page, 'button')
  await tapSlot(page, 'slot:1:2')
  await tap(page, 'item:den')
  await expect.poll(() => artifactCount(w)).toBe(1)
  const after = await xs()
  const walked = (0.15 * (Date.now() - t0)) / 1000 + 0.01 // faster than any species walks
  expect(await mark()).toBe(true)
  expect(after).toHaveLength(before.length)
  after.forEach((x, i) => expect(Math.abs(x - before[i])).toBeLessThanOrEqual(walked))
  expect(errors).toEqual([])
})

test('the wallpaper rebuilds for another village saved by another tab', async ({
  page,
  context,
}) => {
  await openAt(page, ROOT)
  await expect.poll(() => stored(page)).not.toBeNull()
  const w = await context.newPage()
  const errors = watchErrors(w)
  await openAt(w, `${ROOT}w/`)
  expect(await w.evaluate(() => window.__rv!.residents.length)).toBe(1)
  // A rebuild replaces window.__rv, so a mark left on it tells whether the scene restarted.
  await w.evaluate(() => ((window.__rv as unknown as { mark?: boolean }).mark = true))
  const other = await context.newPage()
  await open(other, `${ROOT}?demo=full&seed=2&at=${AT}`)
  const snap = await other.evaluate(() => window.__rv!.snapshot())
  const raw = JSON.stringify({ ...snap, savedAt: Date.now() })
  await other.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, raw] as const)
  await expect.poll(() => w.evaluate(() => window.__rv?.residents.length)).toBe(12)
  expect(await w.evaluate(() => (window.__rv as unknown as { mark?: boolean }).mark ?? false)).toBe(
    false,
  )
  expect(await w.evaluate(() => window.__rv!.village)).toBe('readonly')
  await w.waitForTimeout(3_000)
  expect(await stored(w)).toBe(raw)
  expect(errors).toEqual([])
})

test('demo village still: six kinds, twelve residents, no save', async ({ page }) => {
  await open(page, `${ROOT}?demo=full&seed=1&at=2026-01-15T22:00&still=1`)
  const rv = await page.evaluate(() => ({
    kinds: new Set(window.__rv!.artifacts.map((a) => a.kind)).size,
    residents: window.__rv!.residents.length,
  }))
  expect(rv).toEqual({ kinds: 6, residents: 12 })
  await expect(page).toHaveScreenshot('demo.png')
  await page.waitForTimeout(3_000)
  await hideAndLeave(page)
  expect(await stored(page)).toBeNull()
})
