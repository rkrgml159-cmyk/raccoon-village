import { expect, it } from 'vitest'
import type { BootDeps } from '@app/boot'
import type { VillageKind } from '@app/query'
import { FixedClock } from '@domain/time/Clock'
import { createVillageState } from '@domain/village/Simulation'
import { createResident } from '@domain/resident/Resident'
import { withStory } from '../../../src/render/scenes/villageSetup'

const deps = (village: VillageKind): BootDeps =>
  ({ village, clock: new FixedClock('2026-12-04T10:00') }) as unknown as BootDeps
const state = () => createVillageState([createResident('raccoon-1', 0.5)], 1)

it('a read-only wallpaper or a spectator village gets no story: the same object back', () => {
  for (const kind of ['readonly', 'spectator'] as const) {
    const s = state()
    const out = withStory(deps(kind), s)
    expect(out).toBe(s)
    expect('story' in out).toBe(false)
  }
})
it('a saved village gets a story', () => {
  expect(withStory(deps('saved'), state()).story).toMatchObject({ chapter: 0 })
})
