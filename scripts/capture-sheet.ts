/**
 * `npm run capture:sheet -- --relics`: captures/relics.png, the book with all 17 relics found.
 * `npm run capture:sheet -- --book`: captures/book-desktop.png, book-mobile.png, 5 found, coin picked.
 * `npm run capture:sheet -- --subtitles`: captures/subtitles-desktop.png, subtitles-mobile.png, a translator village at speed 24, shot as a subtitled speech bubble appears.
 */
import { mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { ChildProcess } from 'node:child_process'
import type { Browser, BrowserContext, Page } from '@playwright/test'
import { launchBrowser, parseArgs, startPreview, stopPreview, waitForUrl } from './lib'

const PORT = 4177
const AT = '2026-04-10T12:00'
const SEASON_DAYS = ['2026-04-10', '2026-07-10', '2026-10-10', '2026-01-10']
const SEASON_NAMES = ['spring', 'summer', 'autumn', 'winter']
const PHASE_TIMES = [
  ['dawn', '05:30'],
  ['day', '12:00'],
  ['dusk', '18:00'],
  ['night', '23:00'],
]

/** `--demo`: the demo village in each season by day and by night. */
const DEMO_TIMES = [
  ['day', '12:00'],
  ['night', '23:00'],
]
const VIEWS = {
  desktop: { width: 1920, height: 1080 },
  mobile: { width: 390, height: 844 },
} as const

type Hit = { key: string; x: number; y: number; w: number; h: number }
// Plain strings: avoids tsx helper injection (__name) inside the page context.
const rv = <T>(page: Page, expr: string): Promise<T> =>
  page.evaluate(`(() => { const rv = window.__rv; return ${expr}; })()`) as Promise<T>

async function ready(page: Page, url: string): Promise<void> {
  await page.goto(url)
  await page.waitForFunction(
    () => (window as unknown as { __rv?: { ready?: boolean } }).__rv?.ready === true,
  )
}

async function shoot(page: Page, url: string, file: string): Promise<void> {
  await ready(page, url)
  await page.waitForTimeout(300)
  await page.screenshot({ path: file })
  console.log(file)
}

async function tapKey(page: Page, key: string): Promise<void> {
  const b = await rv<Hit | undefined>(page, `rv.hit.find((h) => h.key === ${JSON.stringify(key)})`)
  if (!b) throw new Error(`no ${key} on screen`)
  await page.mouse.click(b.x + b.w / 2, b.y + b.h / 2)
  await page.waitForTimeout(100)
}

/** Taps until decor mode is `want` (a resident walking over a slot takes the tap first). */
async function until(page: Page, want: string, act: () => Promise<void>): Promise<void> {
  for (let n = 0; n < 60; n++) {
    if ((await rv<string>(page, 'rv.mode')) === 'off') await tapKey(page, 'button')
    await act()
    if ((await rv<string>(page, 'rv.mode')) === want) return
    await page.waitForTimeout(400)
  }
  throw new Error(`decor mode never became ${want}`)
}

/**
 * The demo village saved as the player's own and opened at `/` with the test clock. `edit` is a
 * page expression over the snapshot `s` that returns the snapshot to save.
 */
async function openDemoSave(
  browser: Browser,
  base: string,
  view: { width: number; height: number },
  edit: string,
  speed?: number,
): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ viewport: view, deviceScaleFactor: 1 })
  // `?at` would make the saved village a spectator: the clock goes in through the test hook.
  const hook = speed === undefined ? '' : `, speed: ${speed}`
  await ctx.addInitScript(`window.__rvTest = { at: ${JSON.stringify(AT)}${hook} }`)
  const page = await ctx.newPage()
  await ready(page, `${base}?demo=full&seed=1&at=${encodeURIComponent(AT)}`)
  const raw = await rv<string>(
    page,
    `(() => { const s = rv.snapshot(); return JSON.stringify(${edit}) })()`,
  )
  await page.evaluate(`localStorage.setItem('rv.village', ${JSON.stringify(raw)})`)
  await ready(page, base)
  return { ctx, page }
}

/**
 * `--decor`: the demo village as a save, decor mode with each of its three rows open, on both
 * screens (`decor-<row>.png` wide, `decor-<row>-mobile.png` portrait).
 */
async function shootDecor(browser: Browser, base: string, outDir: string): Promise<void> {
  for (const [name, view] of Object.entries(VIEWS))
    await shootDecorOn(browser, base, outDir, view, name === 'mobile' ? '-mobile' : '')
}

async function shootDecorOn(
  browser: Browser,
  base: string,
  outDir: string,
  view: { width: number; height: number },
  suffix: string,
): Promise<void> {
  // Enough of everything that every item shows lit.
  const { ctx, page } = await openDemoSave(
    browser,
    base,
    view,
    `Object.assign(s, { inventory: { acorn: 999, glint: 99, heart: 99 } })`,
  )
  const rows: [string, () => Promise<void>][] = [
    [
      'build',
      async () => {
        const keys = await rv<string[]>(page, 'rv.hit.map((h) => h.key)')
        const slot = keys.find((k) => k.startsWith('slot:'))
        if (!slot) throw new Error('no empty slot')
        await tapKey(page, slot)
      },
    ],
    [
      'artifact',
      async () => {
        const den = await rv<{ lane: number; i: number }>(
          page,
          `rv.artifacts.find((a) => a.kind === 'den')`,
        )
        await tapKey(page, `artifact:${den.lane}:${den.i}`)
      },
    ],
    [
      'resident',
      async () => {
        // Any resident; a slot mark over its feet would take the tap, so aim at the body.
        const p = await rv<{ x: number; y: number }>(
          page,
          'rv.positions[Math.floor(Math.random() * rv.positions.length)]',
        )
        await page.mouse.click(p.x, p.y - 40)
        await page.waitForTimeout(100)
      },
    ],
  ]
  for (const [want, act] of rows) {
    await until(page, want, act)
    await page.waitForTimeout(400) // the row fades in over 250 ms
    const file = join(outDir, `decor-${want}${suffix}.png`)
    await page.screenshot({ path: file })
    console.log(file)
    await page.keyboard.press('Escape')
  }
  await ctx.close()
}

const RELICS = (
  JSON.parse(readFileSync(resolve('data/story/relics.json'), 'utf8')) as { id: string }[]
).map((r) => r.id)

/**
 * `--relics` / `--book`: the demo village as a save with `story` on it, loaded at `/` with the test
 * clock, then leaf button and book button; `pick` taps one relic. No chapter may advance on load
 * (17 relics is chapter 4; fewer stays chapter 3), so no chapter name is in the shot.
 */
async function shootBook(
  browser: Browser,
  base: string,
  file: string,
  view: { width: number; height: number },
  story: { chapter: number; relics: string[] },
  pick?: string,
): Promise<void> {
  const full = {
    ...story,
    ch2At: Date.parse(AT),
    ch2Season: 'spring',
    firsts: { beast: true, human: true },
    unseen: 0,
  }
  const peak = 's.artifacts.reduce((n, a) => n + (a.stage ?? 1), 0)'
  const { ctx, page } = await openDemoSave(
    browser,
    base,
    view,
    `Object.assign(s, { story: Object.assign(${JSON.stringify(full)}, { peak: ${peak} }) })`,
  )
  // One tap each, then wait: a second tap on `book` would close the book again.
  await tapKey(page, 'button')
  await page.waitForFunction(`window.__rv.hit.some((h) => h.key === 'book')`)
  await tapKey(page, 'book')
  await page.waitForFunction('window.__rv.book !== undefined')
  if (pick) {
    await tapKey(page, `relic:${pick}`)
    await page.waitForFunction(`window.__rv.book?.pick === ${JSON.stringify(pick)}`)
  }
  await page.waitForTimeout(400) // settle time: the book does not fade, it just has to draw
  const shown = await rv<[number, string | undefined]>(page, '[rv.story.chapter, rv.caption]')
  if (shown[0] !== story.chapter || shown[1] !== undefined)
    throw new Error(`chapter ${shown[0]}, caption ${shown[1]}: the save advanced on load`)
  await page.screenshot({ path: file })
  console.log(file)
  await ctx.close()
}

/**
 * `--subtitles`: a translator village (chapter 4, 3 relics) at speed 24, shot the moment a speech
 * bubble with a subtitle is on screen. Both screens, to see the wider bubble stay inside the edges.
 */
async function shootSubtitles(browser: Browser, base: string, outDir: string): Promise<void> {
  const full = {
    chapter: 4,
    relics: ['rusty-spoon', 'calendar', 'translator'],
    ch2At: Date.parse(AT),
    ch2Season: 'spring',
    firsts: { beast: true, human: true },
    unseen: 0,
  }
  const peak = 's.artifacts.reduce((n, a) => n + (a.stage ?? 1), 0)'
  for (const [name, view] of Object.entries(VIEWS)) {
    const { ctx, page } = await openDemoSave(
      browser,
      base,
      view,
      `Object.assign(s, { story: Object.assign(${JSON.stringify(full)}, { peak: ${peak} }) })`,
      24,
    )
    // The speaker must be on screen (the portrait view shows part of the lane) and the bubble young:
    // only a bubble first seen in this very poll counts, so the shot cannot land on one fading out.
    await page.waitForFunction(
      `(() => {
        window.__rvSeen ??= new Set()
        const fresh = window.__rv.bubbles.filter((b) => !window.__rvSeen.has(b.id))
        for (const b of window.__rv.bubbles) window.__rvSeen.add(b.id)
        return fresh.some((b) => {
          if (b.kind !== 'speech' || typeof b.subtitle !== 'string') return false
          const i = window.__rv.residents.findIndex((r) => r.id === b.residentId)
          const p = window.__rv.positions[i]
          return p !== undefined && p.x > 60 && p.x < innerWidth - 60 && p.y > 80 && p.y < innerHeight
        })
      })()`,
      undefined,
      { timeout: 150_000 },
    )
    await page.waitForTimeout(300) // past the 250 ms fade-in; the bubble stays 3.5 s
    const file = join(outDir, `subtitles-${name}.png`)
    await page.screenshot({ path: file })
    console.log(file)
    await ctx.close()
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2))
  const skins = process.argv.includes('--skins')
  const artifacts = process.argv.includes('--artifacts')
  const demo = process.argv.includes('--demo')
  const decor = process.argv.includes('--decor')
  const relics = process.argv.includes('--relics')
  const book = process.argv.includes('--book')
  const subtitles = process.argv.includes('--subtitles')
  const outDir = resolve(args.out ?? 'captures')
  mkdirSync(outDir, { recursive: true })
  let server: ChildProcess | undefined
  try {
    server = startPreview(PORT)
    const base = `http://localhost:${PORT}/raccoon-village/`
    await waitForUrl(base)
    const browser = await launchBrowser()
    try {
      const context = await browser.newContext({
        viewport:
          !args.duet && args.species !== 'all' && args.bg !== '1' && args.portrait !== '1'
            ? { width: 1920, height: 1200 }
            : { width: 1280, height: 720 },
        deviceScaleFactor: 1,
      })
      const page = await context.newPage()
      const at = encodeURIComponent(AT)
      if (demo) {
        for (const [name, view] of Object.entries(VIEWS)) {
          const ctx = await browser.newContext({ viewport: view, deviceScaleFactor: 1 })
          const p = await ctx.newPage()
          for (let s = 0; s < SEASON_DAYS.length; s++) {
            for (const [phase, time] of DEMO_TIMES) {
              const t = encodeURIComponent(`${SEASON_DAYS[s]}T${time}`)
              const file = join(outDir, `demo-${SEASON_NAMES[s]}-${phase}-${name}.png`)
              await shoot(p, `${base}?demo=full&seed=1&at=${t}&still=1`, file)
            }
          }
          await ctx.close()
        }
      } else if (decor) {
        await shootDecor(browser, base, outDir)
      } else if (relics) {
        await shootBook(browser, base, join(outDir, 'relics.png'), VIEWS.desktop, {
          chapter: 4,
          relics: RELICS,
        })
      } else if (book) {
        const found = ['rusty-spoon', 'calendar', 'coin', 'keys', 'umbrella']
        for (const [name, view] of Object.entries(VIEWS))
          await shootBook(
            browser,
            base,
            join(outDir, `book-${name}.png`),
            view,
            { chapter: 3, relics: found },
            'coin',
          )
      } else if (subtitles) {
        await shootSubtitles(browser, base, outDir)
      } else if (artifacts) {
        // 14 pictures x 4 seasons at a whole-pixel scale.
        const wide = await browser.newContext({
          viewport: { width: 2900, height: 1000 },
          deviceScaleFactor: 1,
        })
        await shoot(
          await wide.newPage(),
          `${base}?sheet=artifacts&at=${at}&still=1`,
          join(outDir, 'sheet-artifacts.png'),
        )
        await wide.close()
      } else if (skins) {
        // 25 species x 8 skins at whole-pixel scale 2 (cells 48x40).
        const wide = await browser.newContext({
          viewport: { width: 2900, height: 1000 },
          deviceScaleFactor: 1,
        })
        await shoot(
          await wide.newPage(),
          `${base}?sheet=skins&at=${at}&still=1`,
          join(outDir, 'sheet-skins.png'),
        )
        await wide.close()
      } else if (args.duet) {
        const d = args.duet
        await shoot(
          page,
          `${base}?duet=${d}&at=${at}&seed=1&still=1`,
          join(outDir, `duet-${d}.png`),
        )
      } else if (args.species === 'all') {
        await shoot(page, `${base}?species=all&at=${at}&still=1`, join(outDir, 'showcase.png'))
      } else if (args.bg !== '1' && args.portrait !== '1') {
        const id = args.sheet ?? 'raccoon'
        await shoot(page, `${base}?sheet=${id}&at=${at}&still=1`, join(outDir, `sheet-${id}.png`))
      }
      if (args.bg === '1') {
        for (let s = 0; s < SEASON_DAYS.length; s++) {
          for (const [phase, time] of PHASE_TIMES) {
            const t = encodeURIComponent(`${SEASON_DAYS[s]}T${time}`)
            const file = join(outDir, `bg-${SEASON_NAMES[s]}-${phase}.png`)
            await shoot(page, `${base}?at=${t}&still=1&seed=1`, file)
          }
        }
      }
      if (args.portrait === '1') {
        // Tall phone (portrait, camera zoom 2): checks the sky meets the ground band with no seam.
        const tall = await browser.newContext({
          viewport: { width: 1080, height: 2400 },
          deviceScaleFactor: 1,
        })
        await shoot(
          await tall.newPage(),
          `${base}?at=${at}&still=1&seed=1`,
          join(outDir, 'portrait-tall.png'),
        )
        await tall.close()
      }
    } finally {
      await browser.close()
    }
  } finally {
    stopPreview(server)
  }
}

main().catch((e: unknown) => {
  console.error(e)
  process.exit(1)
})
