import Phaser from 'phaser'
import { CAPTION_Y, captionAlpha, captionShowing } from '@domain/story/Caption'
import { FONT } from './BubbleLayer'

/** Above the balloons (2,000,000), below the decor UI (3,000,000). */
const DEPTH = 2_500_000
const TEXT_PX = 28
const TEXT_COLOR = '#f4efe6'
const SHADOW = '#2b2b2b'

/**
 * A new chapter's name at the top middle of the screen for a few seconds (spec 4). Screen UI:
 * placed in screen pixels whatever the camera zoom, no night tint, takes no taps.
 */
export class ChapterCaption {
  private readonly text: Phaser.GameObjects.Text
  private shownAt = -Infinity

  constructor(private readonly scene: Phaser.Scene) {
    this.text = scene.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: `${TEXT_PX}px`, color: TEXT_COLOR })
      .setShadow(0, 2, SHADOW, 4, false, true)
      .setOrigin(0.5, 0.5)
      .setDepth(DEPTH)
      .setVisible(false)
  }

  /** Shows `text` from `now`; a name still on screen is replaced and its time starts again. */
  show(text: string, now: number): void {
    this.text.setText(text)
    this.shownAt = now
  }

  /** True while a name is on screen at `now`. */
  showing(now: number): boolean {
    return captionShowing(now - this.shownAt)
  }

  /** Places and fades the name; returns it while it shows. */
  sync(now: number): string | undefined {
    const alpha = captionAlpha(now - this.shownAt)
    this.text.setVisible(alpha > 0)
    if (alpha <= 0) return undefined
    const cam = this.scene.cameras.main
    // Screen (cam.width / 2, cam.height * CAPTION_Y) in world space, scaled against the zoom.
    const x = cam.scrollX + cam.width / 2
    const y = (cam.height * CAPTION_Y - cam.height / 2) / cam.zoom + cam.height / 2 + cam.scrollY
    this.text
      .setPosition(x, y)
      .setScale(1 / cam.zoom)
      .setAlpha(alpha)
    return this.text.text
  }

  destroy(): void {
    this.text.destroy()
  }
}
