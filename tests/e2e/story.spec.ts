import { test, expect } from '@playwright/test'
import story from '../../data/dialogue/story.json' with { type: 'json' }
import ui from '../../data/ui.json' with { type: 'json' }
import {
  ROOT,
  hitKeys,
  mode,
  open,
  openAt,
  overlap,
  richVillage,
  stored,
  tap,
  tapSlot,
} from './helpers'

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

test('the book opens from decor mode, shows the spoon, and closes three ways', async ({
  page,
  viewport,
}) => {
  await richVillage(page, { acorn: 999 })
  await tap(page, 'button')
  await tapSlot(page, 'slot:1:2')
  await tap(page, 'item:den')
  // The den gives the spoon; a dig on the same build may add a second relic.
  await page.waitForFunction(() => window.__rv!.story?.relics.includes('rusty-spoon'))
  // decor mode is still on after the build
  await tap(page, 'book')
  await expect.poll(() => mode(page)).toBe('book')
  await expect.poll(() => page.evaluate(() => window.__rv!.story!.unseen)).toBe(0)
  const { boxes, found } = await page.evaluate(() => ({
    boxes: window.__rv!.hit,
    found: window.__rv!.story!.relics,
  }))
  const cells = boxes.filter((b) => /^(relic|empty):/.test(b.key))
  expect(cells).toHaveLength(17)
  const relics = cells.filter((b) => b.key.startsWith('relic:')).map((b) => b.key)
  expect(relics).toContain('relic:rusty-spoon')
  expect(relics.sort()).toEqual(found.map((id) => `relic:${id}`).sort())
  for (const b of cells) {
    expect(Math.min(b.w, b.h)).toBeGreaterThanOrEqual(44)
    expect(
      b.x >= 0 && b.y >= 0 && b.x + b.w <= viewport!.width && b.y + b.h <= viewport!.height,
    ).toBe(true)
  }
  await tap(page, 'relic:rusty-spoon')
  await expect.poll(() => page.evaluate(() => window.__rv!.book?.pick)).toBe('rusty-spoon')
  await page.keyboard.press('Escape')
  await expect.poll(() => mode(page)).toBe('on')
  await tap(page, 'book')
  await tap(page, 'book')
  await expect.poll(() => mode(page)).toBe('on')
  await tap(page, 'book')
  await page.mouse.click(4, Math.round(viewport!.height / 2))
  await expect.poll(() => mode(page)).toBe('on')
})

test('the book button never covers a slot, a building or the menu row', async ({ page }) => {
  await openAt(page, ROOT)
  await tap(page, 'button')
  await tapSlot(page, 'slot:2:2')
  await expect.poll(() => hitKeys(page)).toContain('item:den')
  const hit = await page.evaluate(() => window.__rv!.hit.map((h) => ({ ...h })))
  const book = hit.find((h) => h.key === 'book')!
  const others = hit.filter((h) => /^(slot|artifact|item):/.test(h.key) || h.key === 'button')
  expect(others.filter((h) => /^(slot|artifact):/.test(h.key))).toHaveLength(15)
  for (const o of others) expect(overlap(book, o), o.key).toBe(false)
})
