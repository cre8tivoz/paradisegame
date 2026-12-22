import type { IsoCamera } from '../systems/iso-camera.ts'

/**
 * Pointer input for click, tap, camera drag and touch pinch-zoom.
 *
 * One primary pointer drives orbit. A gesture becomes a camera drag after 6
 * CSS pixels of travel; a gesture that stays under that is a click on pointer
 * up. A second touch starts a pinch: two fingers scale the camera distance,
 * and neither finger starts an orbit drag or fires a click. Hover callbacks
 * run only on pointer move for fine pointers, never for touch.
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
/** A swipe across a phone turns the camera about half way round. */
const TOUCH_GAIN = 1.9

export class PointerControl {
  private readonly canvas: HTMLCanvasElement
  private readonly iso: IsoCamera
  private readonly callbacks: PointerCallbacks
  private pointerId: number | null = null
  private pointerType = 'mouse'
  private startX = 0
  private startY = 0
  private dragging = false
  private readonly touches = new Map<number, { x: number; y: number }>()
  private pinching = false
  private lastPinchDistance = 0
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
    this.touches.clear()
    this.pinching = false
    this.lastPinchDistance = 0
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
    if (event.pointerType === 'touch') {
      this.handleTouchDown(event)
      return
    }
    if (this.pointerId !== null) {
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

  private handleTouchDown(event: PointerEvent): void {
    if (this.callbacks.isBlocked?.() === true) {
      return
    }
    if (this.pinching) {
      this.touches.set(event.pointerId, { x: event.clientX, y: event.clientY })
      return
    }
    if (this.pointerId === null) {
      this.callbacks.onPrimaryDown()
      this.touches.set(event.pointerId, { x: event.clientX, y: event.clientY })
      this.pointerId = event.pointerId
      this.pointerType = 'touch'
      this.startX = event.clientX
      this.startY = event.clientY
      this.dragging = false
      return
    }
    // A second touch turns the gesture into a pinch. It never starts a drag
    // or a click, and any single-finger drag in progress is cancelled.
    this.touches.set(event.pointerId, { x: event.clientX, y: event.clientY })
    this.beginPinch()
  }

  private beginPinch(): void {
    if (this.dragging) {
      this.iso.onPointerUp()
    }
    this.dragging = false
    this.pointerId = null
    this.pinching = true
    this.lastPinchDistance = this.pinchDistance()
  }

  private pinchDistance(): number {
    const points = [...this.touches.values()]
    if (points.length < 2) return 0
    return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y)
  }

  private updatePinch(): void {
    if (!this.pinching) return
    const distance = this.pinchDistance()
    if (this.lastPinchDistance > 0 && distance > 0) {
      const scale = distance / this.lastPinchDistance
      if (Math.abs(scale - 1) > 1e-4) {
        this.iso.zoomBy(scale)
      }
    }
    this.lastPinchDistance = distance
  }

  private readonly handleMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') {
      const touch = this.touches.get(event.pointerId)
      if (touch === undefined) return
      touch.x = event.clientX
      touch.y = event.clientY
      if (this.pinching) {
        this.updatePinch()
        return
      }
      if (this.pointerId === null || event.pointerId !== this.pointerId) {
        return
      }
    } else if (this.pointerId === null) {
      if (event.target === this.canvas) {
        this.callbacks.onHover(event.clientX, event.clientY)
      } else {
        this.callbacks.onHoverEnd()
      }
      return
    } else if (event.pointerId !== this.pointerId) {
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
      this.iso.onPointerMove(event.clientX, event.clientY, this.pointerType === 'touch' ? TOUCH_GAIN : 1)
    }
  }

  private readonly handleUp = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') {
      const known = this.touches.delete(event.pointerId)
      if (this.pinching) {
        // Either pinch finger lifting ends the pinch. A leftover finger is
        // ignored until it lifts, so it cannot orbit or fire a click.
        this.pinching = false
        this.lastPinchDistance = 0
        this.pointerId = null
        this.dragging = false
        return
      }
      if (!known || event.pointerId !== this.pointerId) {
        return
      }
    } else if (event.pointerId !== this.pointerId) {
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
    if (event.pointerType === 'touch') {
      this.touches.delete(event.pointerId)
      if (this.pinching) {
        this.pinching = false
        this.lastPinchDistance = 0
        this.pointerId = null
        this.dragging = false
        return
      }
    }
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
