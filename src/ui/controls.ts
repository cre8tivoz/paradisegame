/**
 * Action button, notebook button, phone zoom buttons and responsive hint text.
 *
 * One host element (#hud) holds these plus the look line, dialogue panel and
 * notebook. Buttons are real buttons so they work with pointer, touch and
 * keyboard focus. The zoom buttons only show on touch screens.
 */

export type ActionLabel = 'Look' | 'Examine' | 'Tag' | 'Talk' | 'Get in' | 'Search' | 'Read'

export interface ControlCallbacks {
  onAction: () => void
  onNotebook: () => void
  onZoomIn: () => void
  onZoomOut: () => void
}

export class ActionControls {
  private readonly hudRoot: HTMLElement
  private readonly actionButton: HTMLButtonElement
  private readonly notebookButton: HTMLButtonElement
  private readonly zoomControls: HTMLDivElement
  private readonly hint: HTMLParagraphElement
  private readonly callbacks: ControlCallbacks
  private readonly coarseQuery: MediaQueryList
  private readonly unsubscribes: Array<() => void> = []

  private actionLabel: ActionLabel | null = null
  private worldHidden = false
  private notebookOpen = false
  private chapterMode = false

  constructor(hudRoot: HTMLElement, callbacks: ControlCallbacks) {
    this.hudRoot = hudRoot
    this.callbacks = callbacks

    this.hint = document.createElement('p')
    this.hint.id = 'hint'
    this.hint.className = 'hint'
    hudRoot.appendChild(this.hint)

    this.actionButton = document.createElement('button')
    this.actionButton.id = 'action-button'
    this.actionButton.className = 'action-button'
    this.actionButton.type = 'button'
    this.actionButton.hidden = true
    this.actionButton.addEventListener('click', () => {
      this.callbacks.onAction()
    })
    hudRoot.appendChild(this.actionButton)

    this.notebookButton = document.createElement('button')
    this.notebookButton.id = 'notebook-button'
    this.notebookButton.className = 'notebook-button'
    this.notebookButton.type = 'button'
    this.notebookButton.setAttribute('aria-expanded', 'false')
    this.notebookButton.innerHTML = 'Notebook <span class="key-hint">N</span>'
    this.notebookButton.addEventListener('click', () => {
      this.callbacks.onNotebook()
    })
    hudRoot.appendChild(this.notebookButton)

    this.zoomControls = document.createElement('div')
    this.zoomControls.className = 'zoom-controls'
    this.zoomControls.setAttribute('role', 'group')
    this.zoomControls.setAttribute('aria-label', 'Camera zoom')
    this.zoomControls.append(
      this.makeZoomButton('zoom-in', 'Zoom in', '+', () => this.callbacks.onZoomIn()),
      this.makeZoomButton('zoom-out', 'Zoom out', '\u2212', () => this.callbacks.onZoomOut()),
    )
    hudRoot.appendChild(this.zoomControls)

    this.coarseQuery = window.matchMedia('(pointer: coarse)')
    const updateHint = (): void => {
      this.refreshHint()
    }
    this.coarseQuery.addEventListener('change', updateHint)
    this.unsubscribes.push(() => {
      this.coarseQuery.removeEventListener('change', updateHint)
    })
    this.refreshHint()
  }

  get isCoarsePointer(): boolean {
    return this.coarseQuery.matches || navigator.maxTouchPoints > 0
  }

  setAction(label: ActionLabel | null): void {
    this.actionLabel = label
    if (label === null) {
      this.actionButton.hidden = true
      this.actionButton.textContent = ''
      return
    }
    this.actionButton.textContent = label
    this.actionButton.hidden = this.worldHidden
  }

  /** Hide action, notebook and zoom buttons while a dialogue or fade owns input. */
  setWorldHidden(hidden: boolean): void {
    this.worldHidden = hidden
    this.actionButton.hidden = hidden || this.actionLabel === null
    this.notebookButton.hidden = hidden || this.chapterMode
    this.zoomControls.hidden = hidden || this.notebookOpen
  }

  /** Chapter 2 has no notebook and no scene 1 HUD controls. */
  setChapterMode(on: boolean): void {
    this.chapterMode = on
    this.notebookButton.hidden = this.worldHidden || this.chapterMode
    this.refreshHint()
  }

  setNotebookOpen(open: boolean): void {
    this.notebookOpen = open
    this.notebookButton.setAttribute('aria-expanded', open ? 'true' : 'false')
    this.notebookButton.innerHTML = open
      ? 'Close <span class="key-hint">N</span>'
      : 'Notebook <span class="key-hint">N</span>'
    this.zoomControls.hidden = open || this.worldHidden
  }

  refreshHint(): void {
    const touch = this.isCoarsePointer
    this.hudRoot.classList.toggle('is-touch', touch)
    // Chapter 2 still walks by clicking only.
    this.hint.textContent = this.chapterMode
      ? touch
        ? 'Tap floor to move · Tap a thing to look · Drag to orbit · Pinch to zoom · Tap the action button'
        : 'Click floor to move · Click a thing to look · Drag to orbit · Scroll to zoom · E act'
      : touch
        ? 'Tap or use the stick to walk · Drag to look around · Pinch to zoom · Tap the action button'
        : 'WASD or click to walk · Shift to run · Drag to look around · Scroll to zoom · E act · N notebook'
  }

  private makeZoomButton(
    id: string,
    label: string,
    text: string,
    onClick: () => void,
  ): HTMLButtonElement {
    const button = document.createElement('button')
    button.id = id
    button.className = 'zoom-button'
    button.type = 'button'
    button.textContent = text
    button.setAttribute('aria-label', label)
    button.title = label
    button.addEventListener('click', onClick)
    return button
  }

  dispose(): void {
    for (const off of this.unsubscribes) {
      off()
    }
    this.unsubscribes.length = 0
    this.hint.remove()
    this.actionButton.remove()
    this.notebookButton.remove()
    this.zoomControls.remove()
  }

  get hasOpenNotebook(): boolean {
    return this.notebookOpen
  }
}
