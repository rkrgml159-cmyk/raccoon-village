import { test, expect } from '@playwright/test'
import story from '../../data/dialogue/story.json' with { type: 'json' }
import ui from '../../data/ui.json' with { type: 'json' }
import {
  AT,
  ROOT,
  demoSave,
  hitKeys,
  mode,
  open,
  openAt,
  overlap,
  putSave,
  richVillage,
  stored,
  tap,
  tapSlot,
  tapWorld,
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
  // The same build may also dig a relic (its roll comes first), so the spoon is not always alone.
  expect(await page.evaluate(() => window.__rv!.story!.relics)).toContain('rusty-spoon')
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
  const saved = JSON.parse((await stored(page))!).story
  expect(saved.chapter).toBe(1)
  expect(saved.relics).toContain('rusty-spoon')
  await page.reload()
  await page.waitForFunction(() => window.__rv?.ready)
  const back = (await page.evaluate(() => window.__rv!.story))!
  expect(back.chapter).toBe(1)
  expect(back.relics).toContain('rusty-spoon')
  expect(back.unseen).toBeGreaterThanOrEqual(1)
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

test('an M2c save without a story opens as chapter 2 with the spoon unseen; the book clears its buildings', async ({
  page,
}) => {
  const raw = await demoSave(page) // the demo village (spectator, `?demo=full&at=`) as a save
  expect(JSON.parse(raw).story).toBeUndefined()
  await putSave(page, raw)
  await openAt(page, ROOT)
  expect(await page.evaluate(() => window.__rv!.story)).toEqual({
    chapter: 2,
    relics: ['rusty-spoon'],
    unseen: 1,
  })
  expect(await page.evaluate(() => window.__rv!.residents.length)).toBe(12)
  await tap(page, 'button')
  await expect.poll(() => hitKeys(page)).toContain('book')
  const hit = await page.evaluate(() => window.__rv!.hit.map((h) => ({ ...h })))
  const book = hit.find((h) => h.key === 'book')!
  for (const w of hit.filter((h) => /^(slot|artifact):/.test(h.key)))
    expect(overlap(book, w), w.key).toBe(false)
})

test('the first beast hushes the village for 4 s, then everyone goes on', async ({ page }) => {
  await openAt(page, ROOT)
  const snap = await page.evaluate(() => window.__rv!.snapshot())
  await putSave(
    page,
    JSON.stringify({
      ...snap,
      inventory: { acorn: 0, glint: 0, heart: 999 },
      artifacts: [
        { kind: 'den', lane: 0, i: 0, stage: 3, spent: 0 },
        { kind: 'den', lane: 0, i: 1, stage: 3, spent: 0 },
      ],
      story: {
        chapter: 2,
        relics: ['rusty-spoon'],
        ch2At: Date.parse(AT),
        ch2Season: 'spring',
        peak: 6,
        firsts: { beast: false, human: false },
        unseen: 0,
      },
    }),
  )
  await openAt(page, ROOT)
  await tap(page, 'button')
  for (let n = 0; n < 3; n++) {
    await tapWorld(page, 'artifact:0:0', 'artifact') // a resident in front may take a tap first
    await tap(page, 'item:invite')
    await expect.poll(() => page.evaluate(() => window.__rv!.residents.length)).toBe(n + 2)
  }
  const id = await page.evaluate(() => window.__rv!.residents.at(-1)!.id)
  expect(id).toMatch(/-j3$/)
  expect(id.startsWith('raccoon-')).toBe(false)
  await page.waitForFunction((j) => window.__rv!.hush === j, id)
  // Everyone awake and out of a duet when the hush starts stands still (sleepers and duets go on).
  const before = await page.evaluate(
    (j) =>
      window
        .__rv!.residents.filter(
          (r) => r.id !== j && r.state !== 'sleep' && r.state !== 'duet' && !r.hidden,
        )
        .map((r) => ({ id: r.id, x: r.x })),
    id,
  )
  expect(before.length).toBeGreaterThan(0)
  await page.waitForTimeout(1000)
  const xs = await page.evaluate(() => window.__rv!.residents.map((r) => ({ id: r.id, x: r.x })))
  for (const r of before) expect(xs.find((o) => o.id === r.id)?.x, r.id).toBe(r.x)
  // The hush runs on the behaviour clock; an unfocused headless window stretches 4 s to ~7 s.
  await page.waitForFunction(() => window.__rv!.hush === undefined, undefined, { timeout: 30_000 })
})

test('spectator parameters: no book button even in a demo village', async ({ page }) => {
  await open(page, '/raccoon-village/?demo=full&seed=1')
  expect((await hitKeys(page)).includes('book')).toBe(false)
  expect(await page.evaluate(() => window.__rv!.story)).toBeUndefined()
})
