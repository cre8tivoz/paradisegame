import { gsap } from 'gsap'

/**
 * Title card one. ASSETS.md: two only, same typeface, white on black.
 *
 * ```
 * ST KILDA
 * 26 FEBRUARY 1994
 * ```
 *
 * Fades in from black, holds, fades out. The world renders underneath the whole
 * time; the card is an overlay, not a cutscene. Its CSS ignores pointer events,
 * so it never blocks input. GSAP handles the timeline, with a short
 * opacity-only version when the player asks for reduced motion.
 */

interface Timing {
  readonly fadeIn: number
  readonly hold: number
  readonly fadeOut: number
}

const NORMAL: Timing = { fadeIn: 0.4, hold: 2.2, fadeOut: 0.6 }
const REDUCED: Timing = { fadeIn: 0.2, hold: 1.2, fadeOut: 0.2 }

export class TitleCard {
  private readonly el: HTMLDivElement
  private readonly mm: gsap.MatchMedia
  private timeline: gsap.core.Timeline | undefined = undefined
  private disposed = false

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div')
    this.el.className = 'title-card'
    this.el.innerHTML = '<span>ST KILDA</span><span>26 FEBRUARY 1994</span>'
    parent.appendChild(this.el)

    this.mm = gsap.matchMedia()
    this.mm.add('(prefers-reduced-motion: reduce)', () => this.play(REDUCED))
    this.mm.add('(prefers-reduced-motion: no-preference)', () => this.play(NORMAL))
  }

  /** Skip or settle the card for screenshots and deterministic tests. */
  skip(): void {
    this.dispose()
  }

  settle(): void {
    this.dispose()
  }

  /** Clean up the timeline and remove the card if the game tears down early. */
  dispose(): void {
    if (this.disposed) {
      return
    }
    this.disposed = true
    this.timeline?.kill()
    this.timeline = undefined
    this.mm.revert()
    this.el.remove()
  }

  private play(timing: Timing): () => void {
    const timeline = gsap.timeline({
      onComplete: () => {
        this.el.remove()
        queueMicrotask(() => {
          this.dispose()
        })
      },
    })
    this.timeline = timeline
    timeline
      .fromTo(
        this.el,
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: timing.fadeIn, ease: 'power2.out' },
      )
      .to(this.el, { autoAlpha: 1, duration: timing.hold, ease: 'none' })
      .to(this.el, { autoAlpha: 0, duration: timing.fadeOut, ease: 'power2.out' })
    return () => {
      timeline.kill()
      if (this.timeline === timeline) {
        this.timeline = undefined
      }
    }
  }
}
