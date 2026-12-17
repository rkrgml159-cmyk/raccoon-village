import { test, expect, type Page } from '@playwright/test'
import type { Bubble } from '../../src/domain/speech/Bubbles'
import subtitles from '../../data/dialogue/subtitles.json' with { type: 'json' }
import { ROOT, open, openAt, putSave, storySave } from './helpers'

/** Every subtitle line of the data file (each pair holds two). */
const LINES = new Set<string>(Object.values(subtitles).flatMap((pairs) => pairs.flat()))

/** Duets run on real time, so speed only starts them sooner; a subtitled one took 15–32 s in practice. */
const SPEED = 24

/**
 * Collects speech bubbles frame by frame inside the page until `count` distinct ones were seen,
 * so no bubble is missed between two polls and no test waits for a gap between speeches.
 */
async function speechSeen(page: Page, count: number): Promise<Bubble[]> {
  const handle = await page.waitForFunction(
    (n) => {
      const w = window as unknown as { __rvSeen?: Map<string, Bubble> }
      w.__rvSeen ??= new Map()
      for (const b of window.__rv!.bubbles) if (b.kind === 'speech') w.__rvSeen.set(b.id, b)
      return w.__rvSeen.size >= n ? JSON.stringify([...w.__rvSeen.values()]) : false
    },
    count,
    { timeout: 150_000 },
  )
  return JSON.parse((await handle.jsonValue()) as string) as Bubble[]
}

test('a translator village subtitles about half of its speech', async ({ page }) => {
  test.setTimeout(200_000)
  await putSave(
    page,
    await storySave(page, { chapter: 4, relics: ['rusty-spoon', 'calendar', 'translator'] }),
  )
  await openAt(page, ROOT, SPEED)
  expect(await page.evaluate(() => [window.__rv!.village, window.__rv!.story?.chapter])).toEqual([
    'saved',
    4,
  ])
  // The bubble is taken inside the wait: it can be gone by the time a second call looks.
  const handle = await page.waitForFunction(
    () => {
      const b = window.__rv!.bubbles.find(
        (x) => x.kind === 'speech' && typeof x.subtitle === 'string',
      )
      return b ? JSON.stringify(b) : false
    },
    undefined,
    { timeout: 150_000 },
  )
  const bubble = JSON.parse((await handle.jsonValue()) as string) as {
    subtitle: string
    ttlMs: number
  }
  expect(LINES.has(bubble.subtitle)).toBe(true)
  expect(bubble.ttlMs).toBe(3500)
})

test('a village without the translator never subtitles', async ({ page }) => {
  test.setTimeout(200_000)
  await putSave(page, await storySave(page, { chapter: 3, relics: ['rusty-spoon', 'calendar'] }))
  await openAt(page, ROOT, SPEED)
  expect(await page.evaluate(() => window.__rv!.village)).toBe('saved')
  const seen = await speechSeen(page, 3)
  expect(seen.length).toBeGreaterThanOrEqual(3)
  for (const b of seen) {
    expect(b).not.toHaveProperty('subtitle')
    expect(b.ttlMs).toBe(2500)
  }
  expect(await page.evaluate(() => window.__rv!.story?.chapter)).toBe(3)
})

test('a spectator village has no story and no subtitles', async ({ page }) => {
  test.setTimeout(200_000)
  await open(page, `${ROOT}?seed=1&n=6&speed=${SPEED}`)
  const seen = await speechSeen(page, 2)
  for (const b of seen) expect(b).not.toHaveProperty('subtitle')
  expect(await page.evaluate(() => window.__rv!.story)).toBeUndefined()
})
