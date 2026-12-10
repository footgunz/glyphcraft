import { describe, expect, it } from 'vitest'
import { prepareForCutting, toMm } from '../src/cutting'
import { difference, rect, shapeBounds, union } from '../src/geometry'
import type { Layer } from '../src/render'

const layer = (id: string, shape: Layer['shape']): Layer => ({ id, label: id, shape, color: '#000', vinyl: 'A' })
const opts = { widthMm: 100, regMarks: false, weedBox: false, removeSmall: false, minPieceMm: 1.5 }

describe('toMm', () => {
  it('converts units', () => {
    expect(toMm(2, 'mm')).toBe(2)
    expect(toMm(1, 'in')).toBeCloseTo(25.4)
    expect(toMm(96, 'px')).toBeCloseTo(25.4)
  })
})

describe('prepareForCutting', () => {
  it('passes empty input through', () => {
    expect(prepareForCutting([], opts)).toEqual({ layers: [], margin: 0, removed: [], removedCount: 0 })
  })
  it('adds marks and the same box to every layer, outside the artwork', () => {
    const a = layer('a', rect(0, 0, 100, 40))
    const b = layer('b', rect(10, 10, 90, 30))
    const out = prepareForCutting([a, b], { ...opts, regMarks: true, weedBox: true }).layers
    const [ba, bb] = out.map((l) => shapeBounds(l.shape))
    expect(ba).toEqual(bb)
    expect(ba.minX).toBeLessThan(0)
    expect(ba.maxX).toBeGreaterThan(100)
  })
  it('splits each corner disc between two layers, turning 90° per corner', () => {
    const art = rect(0, 0, 100, 40)
    const out = prepareForCutting([layer('a', art), layer('b', art)], { ...opts, regMarks: true }).layers
    // With identical artwork, what layer a has and b lacks is a's half of each mark.
    const halves = difference(out[0].shape, out[1].shape).map((p) => shapeBounds([p]))
    expect(halves).toHaveLength(4)
    const size = (b: (typeof halves)[0]) => [b.maxX - b.minX, b.maxY - b.minY]
    const corner = (left: boolean, top: boolean) =>
      halves.find((b) => (b.maxX < 50) === left && (b.maxY < 20) === top)!
    const [w, h] = size(corner(true, true)) // top-left faces left: tall and narrow
    expect(w).toBeCloseTo(h / 2, 1)
    const [w2, h2] = size(corner(false, true)) // top-right faces up: wide and short
    expect(h2).toBeCloseTo(w2 / 2, 1)
    // The two layers together make whole discs, so the union has no step at the split.
    expect(union(out[0].shape, out[1].shape)).toHaveLength(5)
  })
  it('gives every layer full discs when there are more than two', () => {
    const art = rect(0, 0, 100, 40)
    const out = prepareForCutting([layer('a', art), layer('b', art), layer('c', art)], { ...opts, regMarks: true })
      .layers
    expect(difference(out[0].shape, out[1].shape)).toEqual([])
    expect(difference(out[1].shape, out[2].shape)).toEqual([])
  })
  it('drops pieces too small to weed', () => {
    const l = layer('a', union(rect(0, 0, 100, 40), rect(120, 0, 120.1, 0.1)))
    const r = prepareForCutting([l], { ...opts, removeSmall: true })
    expect(r.removedCount).toBe(1)
    expect(shapeBounds(r.layers[0].shape).maxX).toBe(100)
  })
})
