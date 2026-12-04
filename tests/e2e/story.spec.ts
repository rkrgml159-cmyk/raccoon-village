import { test, expect } from '@playwright/test'
import story from '../../data/dialogue/story.json' with { type: 'json' }
import ui from '../../data/ui.json' with { type: 'json' }
import { open, richVillage, stored, tap, tapSlot } from './helpers'

test('a first den: chapter 1, its name for 4 s, the spoon, a sparkle, kept after reload', async ({
  page,
}) => {
  await richVillage(page, { acorn: 999 })
  expect(await page.evaluate(() => window.__rv!.story)).toMatchObject({ chapter: 0, relics: [] })
  await tap(page, 'button')
  await tapSlot(page, 'slot:1:2') // the slot mark takes the tap even with the raccoon on it
  await tap(page, 'item:den')
  await page.waitForFunction(() => window.__rv!.story?.chapter === 1)
  expect(await page.evaluate(() => window.__rv!.story!.relics)).toEqual(['rusty-spoon'])
  await page.waitForFunction((name) => window.__rv!.caption === name, story.chapters[1], {
    timeout: 2000,
  })
  await page.waitForFunction(
    (s) => window.__rv!.bubbles.some((b) => b.text === s),
    ui.icons.sparkle,
    { timeout: 2000 },
  )
  await page.waitForFunction(() => window.__rv!.caption === undefined, undefined, {
    timeout: 6000,
  })
  expect(JSON.parse((await stored(page))!).story).toMatchObject({
    chapter: 1,
    relics: ['rusty-spoon'],
  })
  await page.reload()
  await page.waitForFunction(() => window.__rv?.ready)
  expect(await page.evaluate(() => window.__rv!.story)).toEqual({
    chapter: 1,
    relics: ['rusty-spoon'],
    unseen: 1,
  })
})

test('spectator village: no story, no caption', async ({ page }) => {
  await open(page, '/raccoon-village/?seed=1&n=4')
  expect(await page.evaluate(() => [window.__rv!.story, window.__rv!.caption])).toEqual([
    undefined,
    undefined,
  ])
})
