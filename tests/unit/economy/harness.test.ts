import { describe, expect, it } from 'vitest'
import { completeVillage, runPlayer, wallMs } from './harness'
import { TEST_RULES } from './fixtures'

describe('reference player harness', () => {
  it('keeps an unlocked skin even when wearing it fails', () => {
    // 'crown' has a price but no definition, so `wear` refuses it.
    const rules = {
      ...TEST_RULES,
      start: { ...TEST_RULES.start, glint: 1000 },
      skins: { ...TEST_RULES.skins, crown: 1 },
    }
    expect(runPlayer(1, 1, rules).days[0].skins).toBe(Object.keys(rules.skins).length)
  })
  it('story clock: a real day is 24 hours', () => {
    expect(wallMs(1, 0, 0)).toBe(0)
    expect(wallMs(8, 0, 5)).toBe(7 * 86_400_000 + 5)
    expect(wallMs(2, 1, 0)).toBe(86_400_000 + 43_200_000)
  })
  it('completeVillage: every kind, twelve residents, chapter 2 with the spoon', () => {
    const v = completeVillage(1, TEST_RULES)
    expect(new Set(v.home.artifacts.map((a) => a.kind)).size).toBe(6)
    expect(v.residents).toHaveLength(12)
    expect(v.story).toMatchObject({ chapter: 2, relics: ['rusty-spoon'] })
  })
})
