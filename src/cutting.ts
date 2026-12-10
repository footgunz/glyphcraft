import { type Bounds, type Shape, disc, frame, halfDisc, shapeBounds, splitSmall, union } from './geometry'
import type { Layer } from './render'

// Physical sizes, in mm.
const GAP = 4 // clearance between artwork, marks and weeding box
const MARK = 11 // registration disc diameter
const FRAME = 0.8 // weeding box frame thickness
const SVG_MARGIN = 1 // blank border around everything

export interface CutOptions {
  /** Final SVG width in mm (everything included). */
  widthMm: number
  regMarks: boolean
  weedBox: boolean
  removeSmall: boolean
  minPieceMm: number
}

/**
 * Make export layers friendlier to cut and apply:
 * - drop pieces and holes too small to weed,
 * - add registration discs at the corners so layers line up: with exactly two
 *   colors each corner disc is split between them, half per color, and the
 *   split turns 90° from corner to corner so a rotated or flipped layer can't
 *   line up by accident; with any other count every color gets full discs,
 * - add a weeding box frame around each color.
 * Marks and box are merged into each layer's shape, so they stay locked in
 * position with the artwork when the file is imported into Cricut Design Space.
 *
 * Returns the new layers, the SVG margin (layout units) and the contours that
 * were dropped as too small, so the preview can point them out.
 */
export function prepareForCutting(
  layers: Layer[],
  o: CutOptions,
): { layers: Layer[]; margin: number; removed: Shape; removedCount: number } {
  if (layers.length === 0) return { layers, margin: 0, removed: [], removedCount: 0 }
  const b = shapeBounds(union(...layers.map((l) => l.shape)))
  const artW = b.maxX - b.minX

  // Solve for layout units per mm so the whole SVG, extras included, is widthMm wide.
  const markExtent = o.regMarks ? GAP + MARK : 0
  const boxExtent = o.weedBox ? markExtent + GAP + FRAME : markExtent
  const pad = boxExtent + SVG_MARGIN
  const usable = o.widthMm - 2 * pad
  const k = usable > 0 ? artW / usable : artW / o.widthMm

  const grow = (mm: number): Bounds => ({
    minX: b.minX - mm * k,
    minY: b.minY - mm * k,
    maxX: b.maxX + mm * k,
    maxY: b.maxY + mm * k,
  })

  // Marks differ per layer when split between two colors; the box is shared.
  const twoColor = layers.length === 2
  const marks: Shape[][] = layers.map(() => [])
  if (o.regMarks) {
    const c = grow(GAP + MARK / 2)
    const r = (MARK / 2) * k
    // Clockwise from top-left; layer 0's half faces left, up, right, down in turn.
    const corners = [
      [c.minX, c.minY],
      [c.maxX, c.minY],
      [c.maxX, c.maxY],
      [c.minX, c.maxY],
    ]
    corners.forEach(([x, y], i) => {
      const facing = 180 + 90 * i
      marks.forEach((m, li) => m.push(twoColor ? halfDisc(x, y, r, facing + 180 * li) : disc(x, y, r)))
    })
  }
  const box: Shape[] = o.weedBox ? [frame(grow(boxExtent), FRAME * k)] : []

  const minArea = (Math.PI / 4) * (o.minPieceMm * k) ** 2
  const removed: Shape = []
  const out = layers.map((l, li) => {
    let shape = l.shape
    if (o.removeSmall) {
      const split = splitSmall(shape, minArea)
      shape = split.kept
      removed.push(...split.removed)
    }
    const extras = [...marks[li], ...box]
    return { ...l, shape: extras.length ? union(shape, ...extras) : shape }
  })
  return { layers: out, margin: SVG_MARGIN * k, removed, removedCount: removed.length }
}

export function toMm(value: number, unit: 'mm' | 'in' | 'px'): number {
  return unit === 'mm' ? value : unit === 'in' ? value * 25.4 : (value * 25.4) / 96
}
