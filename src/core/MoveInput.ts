import { Vector2 } from 'three'

/** Thumb travel, as a share of the ring, before Miller moves at all. */
const DEAD = 0.12
/** Up to here he walks, faster the further the stick is pushed. Past it he breaks into a run. */
const WALK_END = 0.8
const TAP_TRAVEL = 8
const TAP_TIME = 260
/**
 * Free movement: WASD, arrow keys, Shift to run, and a thumbstick on touch
 * screens. x is right, y is forward, both relative to the camera.
 *
 * The thumbstick works from anywhere in the lower left of the screen: the ring
 * moves to wherever the thumb lands. A quick tap there is still a tap on the
 * scene behind it.
 */
export class MoveInput {
  private readonly keys = new Set<string>()
  private readonly zone: HTMLDivElement
  private readonly stick: HTMLDivElement
  private readonly onTap: (x: number, y: number) => void
  private readonly knob: HTMLDivElement
  private readonly thumb = new Vector2()
  private readonly out = new Vector2()
  private pointerId: number | null = null
  private readonly centre = new Vector2()
  private readonly start = new Vector2()
  private startTime = 0
  private tap = false

  constructor(hudRoot: HTMLElement, onTap: (x: number, y: number) => void) {
    this.onTap = onTap
    this.zone = document.createElement('div')
    this.zone.className = 'move-zone'
    this.zone.setAttribute('aria-hidden', 'true')
    this.stick = document.createElement('div')
    this.stick.className = 'move-stick'
    this.knob = document.createElement('div')
    this.knob.className = 'move-knob'
    this.stick.appendChild(this.knob)
    this.zone.appendChild(this.stick)
    hudRoot.appendChild(this.zone)
    this.zone.addEventListener('pointerdown', this.onDown)
    this.zone.addEventListener('pointermove', this.onMove)
    this.zone.addEventListener('pointerup', this.onUp)
    this.zone.addEventListener('pointercancel', this.onUp)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.release)
  }

  /** Current direction. Length is 0 to 1. */
  read(): Vector2 {
    const held = (...codes: string[]): number => (codes.some((code) => this.keys.has(code)) ? 1 : 0)
    this.out.set(
      held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'),
      held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'),
    )
    this.out.add(this.thumb)
    if (this.out.lengthSq() > 1) this.out.normalize()
    return this.out
  }

  /** Metres a second for the current input. Shift runs, and so does pushing the stick to its edge. */
  pace(walk: number, run: number): number {
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) return run
    const push = this.thumb.length()
    if (push === 0) return walk
    if (push <= WALK_END) return walk * (0.3 + (0.7 * (push - DEAD)) / (WALK_END - DEAD))
    return walk + ((run - walk) * (push - WALK_END)) / (1 - WALK_END)
  }

  setHidden(hidden: boolean): void {
    if (this.zone.hidden === hidden) return
    this.zone.hidden = hidden
    if (hidden) this.dropStick()
  }

  /** Let go of everything, for example when a conversation starts. */
  readonly release = (): void => {
    this.keys.clear()
    this.dropStick()
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.release)
    this.zone.remove()
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return
    // Arrow keys belong to the volume slider while it has focus.
    if (event.target instanceof HTMLInputElement) return
    this.keys.add(event.code)
  }

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code)
  }

  private readonly onDown = (event: PointerEvent): void => {
    if (this.pointerId !== null) return
    event.preventDefault()
    this.pointerId = event.pointerId
    this.start.set(event.clientX, event.clientY)
    this.startTime = event.timeStamp
    this.tap = true
    this.stick.style.transform = ''
    const box = this.stick.getBoundingClientRect()
    this.centre.set(box.left + box.width / 2, box.top + box.height / 2)
    // On the ring, push away from its middle. Anywhere else, bring the ring to the thumb.
    if (this.centre.distanceTo(this.start) > box.width / 2) {
      this.stick.style.transform = `translate(${this.start.x - this.centre.x}px, ${this.start.y - this.centre.y}px)`
      this.centre.copy(this.start)
    }
    this.stick.classList.add('is-held')
    try {
      this.zone.setPointerCapture(event.pointerId)
    } catch {
      // Scripted events may not have a pointer that can be captured.
    }
    this.track(event)
  }

  private readonly onMove = (event: PointerEvent): void => {
    if (event.pointerId === this.pointerId) this.track(event)
  }

  private readonly onUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return
    const tapped = this.tap && event.type === 'pointerup' && event.timeStamp - this.startTime < TAP_TIME
    this.dropStick()
    if (tapped) this.onTap(event.clientX, event.clientY)
  }

  private track(event: PointerEvent): void {
    const radius = this.stick.offsetWidth * 0.4
    if (Math.hypot(event.clientX - this.start.x, event.clientY - this.start.y) > TAP_TRAVEL) this.tap = false
    this.thumb.set(
      (event.clientX - this.centre.x) / radius,
      -(event.clientY - this.centre.y) / radius,
    )
    if (this.thumb.lengthSq() > 1) this.thumb.normalize()
    if (this.thumb.length() < DEAD) this.thumb.set(0, 0)
    this.knob.style.transform = `translate(${this.thumb.x * radius}px, ${-this.thumb.y * radius}px)`
  }

  private dropStick(): void {
    this.pointerId = null
    this.tap = false
    this.thumb.set(0, 0)
    this.knob.style.transform = ''
    this.stick.style.transform = ''
    this.stick.classList.remove('is-held')
  }
}
