/** How long a new chapter's name stays on screen (spec 4). */
export const CAPTION_MS = 4000
/** Fade in over the first, and out over the last, this many ms. */
export const CAPTION_FADE_MS = 400
/** Height of the name on screen, as a share of the screen height. */
export const CAPTION_Y = 0.12

/** Alpha of a chapter name `ms` after it was shown: 0 before and from `CAPTION_MS` on. */
export function captionAlpha(ms: number): number {
  if (ms < 0 || ms >= CAPTION_MS) return 0
  return Math.min(1, ms / CAPTION_FADE_MS, (CAPTION_MS - ms) / CAPTION_FADE_MS)
}

/** True while a chapter name shown `ms` ago is on screen. */
export function captionShowing(ms: number): boolean {
  return ms >= 0 && ms < CAPTION_MS
}
