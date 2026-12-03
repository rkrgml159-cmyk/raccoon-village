/** Sprite pixels per world unit: a 40px-tall raccoon is ~1/9 of the viewport height. */
const SPRITE_UNITS_PER_VIEW_HEIGHT = 360
/** Screen pixels per sprite pixel at lane scale 1 on a 360-unit view. */
const PX = 1.5

/** Sprite scale: lane scale × the short viewport side (so portrait phones get a small raccoon). */
export function spriteScale(laneScale: number, view: { width: number; height: number }): number {
  return (laneScale * PX * Math.min(view.width, view.height)) / SPRITE_UNITS_PER_VIEW_HEIGHT
}
