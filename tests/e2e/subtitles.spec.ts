import { test, expect } from '@playwright/test'
import subtitles from '../../data/dialogue/subtitles.json' with { type: 'json' }
import { ROOT, open, openAt, putSave, storySave } from './helpers'

/** Every subtitle line of the data file (each pair holds two). */
const LINES = new Set<string>(Object.values(subtitles).flatMap((pairs) => pairs.flat()))

/** Duets are sparse and bubbles last 2.5 s of real time, so even speed 24 can take 90 s to show one. */
const SPEED = 24

const hasSpeech = (): boolean => window.__rv!.bubbles.some((b) => b.kind === 'speech')
const noSpeech = (): boolean => !window.__rv!.bubbles.some((b) => b.kind === 'speech')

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
  test.setTimeout(240_000)
  await putSave(page, await storySave(page, { chapter: 3, relics: ['rusty-spoon', 'calendar'] }))
  await openAt(page, ROOT, SPEED)
  expect(await page.evaluate(() => window.__rv!.village)).toBe('saved')
  for (let i = 0; i < 3; i++) {
    await page.waitForFunction(hasSpeech, undefined, { timeout: 45_000 })
    const seen = await page.evaluate(() => window.__rv!.bubbles)
    for (const b of seen) expect(b).not.toHaveProperty('subtitle')
    for (const b of seen.filter((x) => x.kind === 'speech')) expect(b.ttlMs).toBe(2500)
    await page.waitForFunction(noSpeech, undefined, { timeout: 45_000 })
  }
  expect(await page.evaluate(() => window.__rv!.story?.chapter)).toBe(3)
})

test('a spectator village has no story and no subtitles', async ({ page }) => {
  test.setTimeout(90_000)
  await open(page, `${ROOT}?seed=1&n=6&speed=${SPEED}`)
  await page.waitForFunction(hasSpeech, undefined, { timeout: 45_000 })
  const bubbles = await page.evaluate(() => window.__rv!.bubbles)
  for (const b of bubbles) expect(b).not.toHaveProperty('subtitle')
  expect(await page.evaluate(() => window.__rv!.story)).toBeUndefined()
})
