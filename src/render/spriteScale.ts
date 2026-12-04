/** Sprite pixels per world unit: a 40px-tall raccoon is ~1/9 of the viewport height. */
const SPRITE_UNITS_PER_VIEW_HEIGHT = 360
/** Screen pixels per sprite pixel at lane scale 1 on a 360-unit view. */
const PX = 1.5
/** Widest building picture (den-3), in picture pixels. */
export const MAX_ART_W = 48

/** Sprite scale: lane scale × the short viewport side (so portrait phones get a small raccoon). */
export function spriteScale(laneScale: number, view: { width: number; height: number }): number {
  return (laneScale * PX * Math.min(view.width, view.height)) / SPRITE_UNITS_PER_VIEW_HEIGHT
}

/**
 * Building scale. Portrait: the residents' scale of the lane (buildings may overlap, depth sorts
 * them). Landscape: the same, but a building never grows past one column (`columnPx` wide).
 */
export function artifactScale(
  laneScale: number,
  view: { width: number; height: number },
  columnPx: number,
  portrait: boolean,
): number {
  const s = spriteScale(laneScale, view)
  return portrait ? s : Math.min(s, columnPx / MAX_ART_W)
}

/**
 * Centre x of a picture `widthPx` wide kept inside a view `viewW` wide (both in the same units):
 * clamped to [widthPx / 2, viewW - widthPx / 2], or the view centre when the picture is wider.
 */
export function clampArtifactX(x: number, widthPx: number, viewW: number): number {
  if (widthPx >= viewW) return viewW / 2
  return Math.min(viewW - widthPx / 2, Math.max(widthPx / 2, x))
}
