import { describe, expect, it } from 'vitest'
import { runPlayer } from './harness'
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
})
