import type { IsoCamera } from '../systems/iso-camera.ts'

/**
 * Primary pointer input for click, tap and camera drag.
 *
 * One primary pointer only. A gesture becomes a camera drag after 6 CSS pixels
 * of travel; a gesture that stays under that is a click on pointer up. Hover
 * callbacks run only on pointer move for fine pointers, never for touch.
 */

export interface PointerCallbacks {
  onClick: (clientX: number, clientY: number) => void
  onHover: (clientX: number, clientY: number) => void
  onHoverEnd: () => void
  onPrimaryDown: () => void
  /** True while a dialogue, the notebook, or the ending blocks the world. */
  isBlocked?: () => boolean
}

const DRAG_THRESHOLD = 6

export class PointerControl {
  private readonly canvas: HTMLCanvasElement
  private readonly iso: IsoCamera
  private readonly callbacks: PointerCallbacks
  private pointerId: number | null = null
  private pointerType = 'mouse'
  private startX = 0
  private startY = 0
  private dragging = false
  private readonly unsubscribes: Array<() => void> = []

  constructor(canvas: HTMLCanvasElement, iso: IsoCamera, callbacks: PointerCallbacks) {
    this.canvas = canvas
    this.iso = iso
    this.callbacks = callbacks

    this.on(this.canvas, 'pointerdown', this.handleDown)
    this.on(this.canvas, 'wheel', this.handleWheel, { passive: false })
    this.on(window, 'pointermove', this.handleMove)
    this.on(window, 'pointerup', this.handleUp)
    this.on(window, 'pointercancel', this.handleCancel)
  }

  dispose(): void {
    for (const off of this.unsubscribes) {
      off()
    }
    this.unsubscribes.length = 0
    this.pointerId = null
    this.dragging = false
  }

  private on<K extends keyof WindowEventMap>(
    target: Window | HTMLCanvasElement,
    type: K,
    handler: (event: WindowEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ): void {
    target.addEventListener(type, handler as EventListener, options)
    this.unsubscribes.push(() => {
      target.removeEventListener(type, handler as EventListener, options)
    })
  }

  private readonly handleDown = (event: PointerEvent): void => {
    if (this.pointerId !== null) {
      // A second touch never starts a drag or a click.
      return
    }
    // Synthetic test events have an empty pointerType and default isPrimary
    // to false; treat them like a primary mouse pointer.
    if (!event.isPrimary && event.pointerType !== '') {
      return
    }
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return
    }
    this.callbacks.onPrimaryDown()
    if (this.callbacks.isBlocked?.() === true) {
      return
    }
    this.pointerId = event.pointerId
    this.pointerType = event.pointerType
    this.startX = event.clientX
    this.startY = event.clientY
    this.dragging = false
  }

  private readonly handleMove = (event: PointerEvent): void => {
    if (this.pointerId === null) {
      if (event.pointerType === 'touch') {
        return
      }
      if (event.target === this.canvas) {
        this.callbacks.onHover(event.clientX, event.clientY)
      } else {
        this.callbacks.onHoverEnd()
      }
      return
    }
    if (event.pointerId !== this.pointerId) {
      return
    }
    const dx = event.clientX - this.startX
    const dy = event.clientY - this.startY
    if (!this.dragging && Math.hypot(dx, dy) >= DRAG_THRESHOLD) {
      this.dragging = true
      this.callbacks.onHoverEnd()
      this.iso.onPointerDown(this.startX, this.startY)
    }
    if (this.dragging) {
      this.iso.onPointerMove(event.clientX, event.clientY)
    }
  }

  private readonly handleUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) {
      return
    }
    const wasDrag = this.dragging
    if (wasDrag) {
      this.iso.onPointerUp()
    }
    this.pointerId = null
    this.dragging = false
    if (this.pointerType !== 'touch') {
      // Pointer may have ended over the canvas; refresh hover on the next move.
      this.callbacks.onHoverEnd()
    }
    if (!wasDrag) {
      this.callbacks.onClick(event.clientX, event.clientY)
    }
  }

  private readonly handleCancel = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) {
      return
    }
    if (this.dragging) {
      this.iso.onPointerUp()
    }
    this.pointerId = null
    this.dragging = false
  }

  private readonly handleWheel = (event: WheelEvent): void => {
    event.preventDefault()
    if (this.callbacks.isBlocked?.() === true) {
      return
    }
    this.iso.onWheel(event.deltaY)
  }
}
