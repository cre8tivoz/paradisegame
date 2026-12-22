import { gsap } from 'gsap'
import { emit, on } from './events.ts'
import { Save } from './save.ts'
import type { SceneId } from './save.ts'
import type { Chapter2Save } from '../chapter2/story.ts'
import type { Chapter3Save } from '../chapter3/story.ts'
import type { Chapter4Save } from '../chapter4/story.ts'

/**
 * Scene manager. Owns the fade and the save written on a scene boundary.
 *
 * Step 14. The exit fade used to live in main.ts as scaffolding; this is what
 * owns it. Completing scene 1 blacks out, saves, holds through a short beat,
 * then calls `onFaded` so the game can mount the next scene. `revealNextScene`
 * lifts the black once that scene is behind it. No title card — ASSETS.md
 * allows two in the whole game and neither is here. The fade is a GSAP
 * autoAlpha timeline so reduced motion can shorten it.
 */

export interface SceneEvidenceSource {
  /** Evidence IDs currently filed, catalogue order. */
  listIds(): readonly string[]
}

const FADE_SECONDS = 0.6
const REDUCED_FADE_SECONDS = 0.15
/** A short beat on black before the next scene mounts. */
const HOLD_SECONDS = 0.5
const REDUCED_HOLD_SECONDS = 0.2
const REVEAL_SECONDS = 0.5
const REDUCED_REVEAL_SECONDS = 0.15

export class SceneManager {
  private readonly save = new Save()
  private readonly fade: HTMLDivElement
  private readonly evidence: SceneEvidenceSource
  private readonly onFaded: (() => void) | undefined
  private current: SceneId = 'scene1'
  private completed = false
  private revealed = false
  private disposed = false
  private fadeMatchMedia: gsap.MatchMedia | undefined = undefined
  private readonly unsub: () => void

  constructor(hudRoot: HTMLElement, evidence: SceneEvidenceSource, onFaded?: () => void) {
    this.evidence = evidence
    this.onFaded = onFaded

    this.fade = document.createElement('div')
    this.fade.className = 'scene-fade'
    hudRoot.appendChild(this.fade)

    const stored = this.save.read()
    if (stored !== undefined) {
      this.current = stored.current
    }

    this.unsub = on('scene:complete', ({ id }) => {
      this.onComplete(id)
    })
  }

  get currentId(): SceneId {
    return this.current
  }

  get isComplete(): boolean {
    return this.completed
  }

  /** Prior save, if any. Boot still loads scene 1 until scene 2 exists. */
  get stored(): ReturnType<Save['read']> {
    return this.save.read()
  }

  /** Write down how far Chapter 2 has got. */
  saveChapter2(progress: Chapter2Save): void {
    this.save.writeChapter2(progress)
  }

  saveChapter3(progress: Chapter3Save): void {
    this.save.writeChapter3(progress)
  }

  saveChapter4(progress: Chapter4Save): void {
    this.save.writeChapter4(progress)
  }

  /** Emit load for the active scene. Call once the world is up. */
  start(): void {
    emit('scene:load', { id: this.current })
  }

  private onComplete(id: string): void {
    if (this.completed || id !== this.current) {
      return
    }
    this.completed = true
    this.save.completeScene(this.current, this.evidence.listIds())
    this.startFade()
  }

  private startFade(): void {
    // Pointer events are blocked from the moment the fade starts, even while
    // the black overlay is still rising.
    this.fade.classList.add('is-out')
    this.fadeMatchMedia?.revert()

    const mm = gsap.matchMedia()
    this.fadeMatchMedia = mm
    mm.add('(prefers-reduced-motion: reduce)', () => this.fadeTimeline(REDUCED_FADE_SECONDS, REDUCED_HOLD_SECONDS))
    mm.add('(prefers-reduced-motion: no-preference)', () => this.fadeTimeline(FADE_SECONDS, HOLD_SECONDS))
  }

  private fadeTimeline(duration: number, hold: number): () => void {
    const timeline = gsap.timeline()
    timeline
      .fromTo(
        this.fade,
        { autoAlpha: 0 },
        { autoAlpha: 1, duration, ease: 'power2.out' },
      )
      .to(this.fade, {
        autoAlpha: 1,
        duration: hold,
        ease: 'none',
        onComplete: () => {
          this.onFaded?.()
        },
      })
    return () => {
      timeline.kill()
    }
  }

  /** Fade the black overlay away once the next scene is mounted behind it. */
  revealNextScene(): void {
    if (this.revealed || this.disposed) {
      return
    }
    this.revealed = true
    this.fadeMatchMedia?.revert()
    this.fadeMatchMedia = undefined
    gsap.killTweensOf(this.fade)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timeline = gsap.timeline({
      onComplete: () => {
        this.fade.classList.remove('is-out')
        gsap.set(this.fade, { autoAlpha: 0 })
      },
    })
    timeline.fromTo(
      this.fade,
      { autoAlpha: 1 },
      { autoAlpha: 0, duration: reduced ? REDUCED_REVEAL_SECONDS : REVEAL_SECONDS, ease: 'power2.out' },
    )
  }

  /** Test hook: snap the ending fade to solid black and hold it. */
  settleFade(): void {
    this.fadeMatchMedia?.revert()
    this.fadeMatchMedia = undefined
    gsap.killTweensOf(this.fade)
    this.fade.classList.add('is-out')
    gsap.set(this.fade, { autoAlpha: 1 })
  }

  /** Test hook: return the scene and fade to an active-play baseline. */
  resetBaseline(): void {
    this.fadeMatchMedia?.revert()
    this.fadeMatchMedia = undefined
    gsap.killTweensOf(this.fade)
    this.completed = false
    this.revealed = false
    this.fade.classList.remove('is-out')
    gsap.set(this.fade, { autoAlpha: 0 })
  }

  dispose(): void {
    this.disposed = true
    this.unsub()
    this.fadeMatchMedia?.revert()
    this.fadeMatchMedia = undefined
    this.fade.remove()
  }
}
