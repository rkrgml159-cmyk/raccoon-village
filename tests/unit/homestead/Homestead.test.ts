import { describe, expect, it } from 'vitest'
import {
  artifactAt,
  beds,
  bigBeds,
  build,
  capacity,
  emptyHome,
  move,
  regenStock,
  remove,
  upgrade,
  type Homestead,
  type Refusal,
} from '../../../src/domain/homestead/Homestead'
import type { ArtifactKind } from '../../../src/domain/economy/Rules'
import type { SlotRef } from '../../../src/domain/homestead/Slots'
import { TEST_RULES as R } from '../economy/fixtures'

const start = R.start
const at = (lane: 0 | 1 | 2, i: number): SlotRef => ({ lane, i })

function ok(r: Homestead | Refusal): Homestead {
  if (typeof r === 'string') throw new Error(`refused: ${r}`)
  return r
}
const rich = (acorn: number): Homestead => ({
  ...emptyHome(1, start),
  inventory: { ...start, acorn },
})
/** Builds `kinds` on lane 0 columns 0.. in order. */
function place(home: Homestead, kinds: ArtifactKind[]): Homestead {
  return kinds.reduce((h, k, i) => ok(build(h, k, at(0, i), R)), home)
}

describe('build', () => {
  it('builds a den at stage 1 and charges acorns', () => {
    const h = ok(build(emptyHome(1, start), 'den', at(1, 2), R))
    expect(h.inventory.acorn).toBe(3)
    expect(h.artifacts[0]).toEqual({ kind: 'den', lane: 1, i: 2, stage: 1, spent: 5 })
  })

  it('gives trees stock 0 and a rising price', () => {
    let h = ok(build(rich(100), 'tree', at(0, 0), R))
    expect(h.artifacts[0]).toMatchObject({ stock: 0, spent: 3 })
    h = ok(build(h, 'tree', at(0, 1), R))
    expect(h.artifacts[1].spent).toBe(8)
  })

  it('leaves stage and stock off plain kinds', () => {
    const a = ok(build(rich(100), 'bench', at(0, 0), R)).artifacts[0]
    expect(a).toEqual({ kind: 'bench', lane: 0, i: 0, spent: 8 })
  })

  it('refuses occupied, max, short and invalid', () => {
    const h = rich(100)
    expect(build(place(h, ['den']), 'tree', at(0, 0), R)).toBe('occupied')
    expect(build(place(h, ['tree', 'tree', 'tree']), 'tree', at(1, 0), R)).toBe('max')
    expect(build({ ...h, inventory: { ...start, acorn: 2 } }, 'tree', at(0, 0), R)).toBe('short')
    expect(build(h, 'den', { lane: 3 as 0, i: 0 }, R)).toBe('invalid')
    expect(build(h, 'den', at(0, 5), R)).toBe('invalid')
    expect(build(h, 'den', at(0, 1.5), R)).toBe('invalid')
  })

  it('does not mutate the input', () => {
    const h = emptyHome(1, start)
    build(h, 'den', at(0, 0), R)
    expect(h.artifacts).toEqual([])
    expect(h.inventory.acorn).toBe(8)
  })
})

describe('move', () => {
  it('keeps stage, stock, spent and inventory', () => {
    const h0 = regenStock(place(rich(100), ['tree']), 300_000, R)
    const h = ok(move(h0, at(0, 0), at(2, 4)))
    expect(artifactAt(h, at(2, 4))).toEqual({ kind: 'tree', lane: 2, i: 4, stock: 0.5, spent: 3 })
    expect(artifactAt(h, at(0, 0))).toBeUndefined()
    expect(h.inventory).toEqual(h0.inventory)
  })

  it('refuses a full target, an empty source and bad slots', () => {
    const h = place(rich(100), ['den', 'bench'])
    expect(move(h, at(0, 0), at(0, 1))).toBe('occupied')
    expect(move(h, at(1, 0), at(1, 1))).toBe('invalid')
    expect(move(h, at(0, 0), at(0, 5))).toBe('invalid')
    expect(move(h, at(0, 7), at(0, 4))).toBe('invalid')
    expect(move(h, at(0, 0), at(0, 0))).toBe('occupied')
  })
})

describe('upgrade', () => {
  it('raises a den step by step', () => {
    let h = place(rich(100), ['den'])
    h = ok(upgrade(h, at(0, 0), R))
    expect(h.artifacts[0]).toMatchObject({ stage: 2, spent: 20 })
    expect(h.inventory.acorn).toBe(100 - 5 - 15)
    h = ok(upgrade(h, at(0, 0), R))
    expect(h.artifacts[0]).toMatchObject({ stage: 3, spent: 50 })
    expect(h.inventory.acorn).toBe(100 - 5 - 15 - 30)
    expect(upgrade(h, at(0, 0), R)).toBe('max')
  })

  it('refuses non-dens, empty and short', () => {
    const h = place(rich(100), ['tree', 'den'])
    expect(upgrade(h, at(0, 0), R)).toBe('invalid')
    expect(upgrade(h, at(2, 2), R)).toBe('invalid')
    expect(upgrade(h, at(0, 9), R)).toBe('invalid')
    expect(upgrade({ ...h, inventory: { ...start, acorn: 14 } }, at(0, 1), R)).toBe('short')
  })
})

describe('capacity', () => {
  it('counts beds, with a cap', () => {
    expect(capacity(emptyHome(1, start), R)).toBe(1)
    const three = (h: Homestead, i: number): Homestead =>
      ok(upgrade(ok(upgrade(h, at(0, i), R)), at(0, i), R))
    let h = place(rich(1000), ['den', 'den', 'den', 'den'])
    for (let i = 0; i < 4; i++) h = three(h, i)
    expect(beds(h)).toBe(12)
    expect(capacity(h, R)).toBe(12)
    const one = ok(upgrade(place(rich(100), ['den', 'den']), at(0, 1), R))
    expect(capacity(one, R)).toBe(4)
  })

  it('counts big beds only from stage 2 up', () => {
    const h = ok(upgrade(place(rich(100), ['den', 'den']), at(0, 1), R))
    expect(bigBeds(h)).toBe(2)
  })
})

describe('remove', () => {
  it('refunds everything spent', () => {
    let h = place(rich(100), ['den'])
    h = ok(upgrade(ok(upgrade(h, at(0, 0), R)), at(0, 0), R))
    const before = h.inventory.acorn
    const r = ok(remove(h, at(0, 0), R, { residents: 1, big: 0 }))
    expect(r.inventory.acorn).toBe(before + 50)
    expect(r.artifacts).toEqual([])
  })

  it('refuses when capacity would drop below residents', () => {
    const h = place(rich(100), ['den'])
    expect(remove(h, at(0, 0), R, { residents: 2, big: 0 })).toBe('capacity')
    expect(ok(remove(h, at(0, 0), R, { residents: 1, big: 0 })).artifacts).toEqual([])
  })

  it('refuses when big beds would drop below big residents', () => {
    const h = ok(upgrade(place(rich(100), ['den']), at(0, 0), R))
    expect(remove(h, at(0, 0), R, { residents: 1, big: 1 })).toBe('bigBeds')
  })

  it('lets non-dens go even when residents already exceed capacity', () => {
    const h = place(rich(100), ['tree'])
    const r = ok(remove(h, at(0, 0), R, { residents: 3, big: 1 }))
    expect(r.artifacts).toEqual([])
    expect(r.inventory.acorn).toBe(h.inventory.acorn + 3)
  })

  it('removes non-dens freely and refuses an empty or bad slot', () => {
    const h = place(rich(100), ['tree'])
    expect(ok(remove(h, at(0, 0), R, { residents: 1, big: 0 })).artifacts).toEqual([])
    expect(remove(h, at(1, 1), R, { residents: 1, big: 0 })).toBe('invalid')
    expect(remove(h, at(0, 5), R, { residents: 1, big: 0 })).toBe('invalid')
  })
})

describe('regenStock', () => {
  it('refills a tree by sim time up to its max', () => {
    const h = place(rich(100), ['tree'])
    expect(Math.floor(regenStock(h, 600_000, R).artifacts[0].stock ?? 0)).toBe(1)
    expect(regenStock(h, 6_000_000, R).artifacts[0].stock).toBe(3)
  })

  it('ignores bad time', () => {
    const h = place(rich(100), ['tree'])
    expect(regenStock(h, -1, R)).toBe(h)
    expect(regenStock(h, NaN, R)).toBe(h)
    expect(regenStock(h, 0, R)).toBe(h)
  })

  it('refills a well slower and leaves stockless kinds alone', () => {
    const h = place(rich(100), ['well', 'bench'])
    const r = regenStock(h, 1_800_000, R)
    expect(r.artifacts[0].stock).toBe(1)
    expect(regenStock(h, 99_000_000, R).artifacts[0].stock).toBe(2)
    expect(r.artifacts[1]).toEqual(h.artifacts[1])
  })
})
