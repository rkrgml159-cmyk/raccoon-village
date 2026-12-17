import { expect, type Page } from '@playwright/test'

export const ROOT = '/raccoon-village/'
export const AT = '2026-04-10T12:00'
export const KEY = 'rv.village'
/** A spectator page of the same origin: it never writes, so storage can be set from it. */
export const NEUTRAL = `${ROOT}?seed=1&n=1&still=1`
export const DEMO = `${ROOT}?demo=full&seed=1&at=${AT}`

export type Snap = ReturnType<NonNullable<Window['__rv']>['snapshot']>

/** A screen box, as in `__rv.hit`. */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export const overlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

export async function open(page: Page, url: string): Promise<void> {
  await page.goto(url)
  await page.waitForFunction(() => window.__rv?.ready)
}

/**
 * A saved village at a fixed clock. The address cannot set the clock of a saved village
 * (that would make it a spectator), so the test page sets the test-only hook instead.
 */
export async function openAt(page: Page, url: string, speed?: number): Promise<void> {
  await page.addInitScript(
    ([at, sp]) => {
      window.__rvTest = sp === undefined ? { at } : { at, speed: sp }
    },
    [AT, speed] as const,
  )
  await open(page, url)
}

export const stored = (page: Page): Promise<string | null> =>
  page.evaluate((k) => localStorage.getItem(k), KEY)

/** Puts `raw` in the save before the village page loads. */
export async function putSave(page: Page, raw: string): Promise<void> {
  await open(page, NEUTRAL)
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, raw] as const)
}

/** The demo village (12 residents, every building kind) as a save made `agoMs` ago. */
export async function demoSave(page: Page, agoMs = 0): Promise<string> {
  await open(page, DEMO)
  const snap = await page.evaluate(() => window.__rv!.snapshot())
  return JSON.stringify({ ...snap, savedAt: Date.now() - agoMs })
}

/**
 * The demo village as a save with `story` on it, filled as `shootBook` in the capture script does:
 * chapter 4 with 3 relics, or chapter 3 with 2, does not advance on load.
 */
export async function storySave(
  page: Page,
  story: { chapter: number; relics: string[] },
): Promise<string> {
  const snap = JSON.parse(await demoSave(page)) as Pick<Snap, 'artifacts'> & Record<string, unknown>
  const peak = snap.artifacts.reduce((n, a) => n + (a.stage ?? 1), 0)
  snap.story = {
    ...story,
    ch2At: Date.parse(AT),
    ch2Season: 'spring',
    firsts: { beast: true, human: true },
    unseen: 0,
    peak,
  }
  return JSON.stringify(snap)
}

/** A new saved village with `inv` added to its stock, loaded at `/`. */
export async function richVillage(page: Page, inv: Partial<Snap['inventory']>): Promise<void> {
  await openAt(page, ROOT)
  const snap = await page.evaluate(() => window.__rv!.snapshot())
  await putSave(page, JSON.stringify({ ...snap, inventory: { ...snap.inventory, ...inv } }))
  await openAt(page, ROOT)
}

export const mode = (page: Page): Promise<string | undefined> =>
  page.evaluate(() => window.__rv?.mode)
export const hitKeys = (page: Page): Promise<string[]> =>
  page.evaluate(() => window.__rv?.hit.map((h) => h.key) ?? [])

/** Clicks the middle of the `__rv.hit` box `key` once it is there. */
export async function tap(page: Page, key: string): Promise<void> {
  await expect.poll(() => hitKeys(page)).toContain(key)
  const b = await page.evaluate((k) => window.__rv!.hit.find((h) => h.key === k)!, key)
  await page.mouse.click(b.x + b.w / 2, b.y + b.h / 2)
}

/**
 * Taps a slot or building until `want` is the mode. A resident drawn over a building takes the
 * tap first (that opens its skin row); from there a building tap opens the building row.
 */
export async function tapWorld(page: Page, key: string, want: string): Promise<void> {
  await expect(async () => {
    await tap(page, key)
    await expect.poll(() => mode(page), { timeout: 500 }).toBe(want)
  }).toPass({ timeout: 40_000 })
}

/** An empty-slot mark takes the tap even with a resident under it (one starts on slot 1:2). */
export async function tapSlot(page: Page, key: string): Promise<void> {
  await tap(page, key)
  await expect.poll(() => mode(page)).toBe('build')
}
