import { Vector2 } from 'three'

/**
 * Free movement: WASD, arrow keys, Shift to run, and a thumbstick on touch
 * screens. x is right, y is forward, both relative to the camera.
 */
export class MoveInput {
  private readonly keys = new Set<string>()
  private readonly stick: HTMLDivElement
  private readonly knob: HTMLDivElement
  private readonly thumb = new Vector2()
  private readonly out = new Vector2()
  private pointerId: number | null = null

  constructor(hudRoot: HTMLElement) {
    this.stick = document.createElement('div')
    this.stick.className = 'move-stick'
    this.stick.setAttribute('aria-hidden', 'true')
    this.knob = document.createElement('div')
    this.knob.className = 'move-knob'
    this.stick.appendChild(this.knob)
    hudRoot.appendChild(this.stick)
    this.stick.addEventListener('pointerdown', this.onDown)
    this.stick.addEventListener('pointermove', this.onMove)
    this.stick.addEventListener('pointerup', this.onUp)
    this.stick.addEventListener('pointercancel', this.onUp)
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

  /** Shift runs. So does pushing the stick right to its edge. */
  get running(): boolean {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.thumb.length() > 0.96
  }

  setHidden(hidden: boolean): void {
    if (this.stick.hidden === hidden) return
    this.stick.hidden = hidden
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
    this.stick.remove()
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
    try {
      this.stick.setPointerCapture(event.pointerId)
    } catch {
      // Scripted events may not have a pointer that can be captured.
    }
    this.track(event)
  }

  private readonly onMove = (event: PointerEvent): void => {
    if (event.pointerId === this.pointerId) this.track(event)
  }

  private readonly onUp = (event: PointerEvent): void => {
    if (event.pointerId === this.pointerId) this.dropStick()
  }

  private track(event: PointerEvent): void {
    const box = this.stick.getBoundingClientRect()
    const radius = box.width * 0.4
    this.thumb.set(
      (event.clientX - box.left - box.width / 2) / radius,
      -(event.clientY - box.top - box.height / 2) / radius,
    )
    if (this.thumb.lengthSq() > 1) this.thumb.normalize()
    if (this.thumb.length() < 0.14) this.thumb.set(0, 0)
    this.knob.style.transform = `translate(${this.thumb.x * radius}px, ${-this.thumb.y * radius}px)`
  }

  private dropStick(): void {
    this.pointerId = null
    this.thumb.set(0, 0)
    this.knob.style.transform = ''
  }
}
