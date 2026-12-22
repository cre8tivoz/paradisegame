/**
 * Action button, notebook button, phone zoom buttons and responsive hint text.
 *
 * One host element (#hud) holds these plus the look line, dialogue panel and
 * notebook. Buttons are real buttons so they work with pointer, touch and
 * keyboard focus. The zoom buttons only show on touch screens.
 */

export type ActionLabel = 'Look' | 'Examine' | 'Tag' | 'Talk' | 'Get in' | 'Search' | 'Read'

/** Something else within reach, offered beside the main action. */
export interface ReachOption {
  readonly id: string
  readonly label: ActionLabel
  readonly name: string
}

export interface ControlCallbacks {
  onAction: () => void
  /** One of the smaller buttons for other things in reach. */
  onReach?: (id: string) => void
  onNotebook: () => void
  onZoomIn: () => void
  onZoomOut: () => void
}

/** "Talk" and "Rosie" read as "Talk to Rosie". The verb stays in the button; this is the rest. */
function phrase(label: ActionLabel, name: string): string {
  if (name === '') return ''
  if (label === 'Get in') return ''
  return (label === 'Talk' ? 'to ' : label === 'Look' ? 'at ' : '') + name
}

export class ActionControls {
  private readonly hudRoot: HTMLElement
  private readonly actionButton: HTMLButtonElement
  private readonly reach: HTMLDivElement
  private readonly notebookButton: HTMLButtonElement
  private readonly zoomControls: HTMLDivElement
  private readonly hint: HTMLParagraphElement
  private readonly callbacks: ControlCallbacks
  private readonly coarseQuery: MediaQueryList
  private readonly unsubscribes: Array<() => void> = []

  private actionLabel: ActionLabel | null = null
  private reachKey = ''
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

    this.reach = document.createElement('div')
    this.reach.className = 'reach-list'
    hudRoot.appendChild(this.reach)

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

  /** `name` is what the button acts on. It shows on the button, after the verb. */
  setAction(label: ActionLabel | null, name = ''): void {
    this.actionLabel = label
    this.actionButton.dataset.name = label === null ? '' : phrase(label, name)
    if (label === null) {
      this.actionButton.hidden = true
      this.actionButton.textContent = ''
      return
    }
    this.actionButton.textContent = label
    this.actionButton.hidden = this.worldHidden
  }

  /** Other things in reach. Each gets its own button, so nothing hides behind anything else. */
  setReach(options: readonly ReachOption[]): void {
    const key = options.map((o) => `${o.id}:${o.label}`).join()
    if (key === this.reachKey) return
    this.reachKey = key
    this.reach.replaceChildren(
      ...options.map((option) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'reach-button'
        button.dataset.id = option.id
        button.textContent = option.label
        button.dataset.name = phrase(option.label, option.name)
        button.addEventListener('click', () => this.callbacks.onReach?.(option.id))
        return button
      }),
    )
  }

  /** The walking tips have done their job. */
  retireHint(): void {
    this.hint.classList.add('is-done')
  }

  /** Hide action, notebook and zoom buttons while a dialogue or fade owns input. */
  setWorldHidden(hidden: boolean): void {
    this.worldHidden = hidden
    this.reach.hidden = hidden
    this.actionButton.hidden = hidden || this.actionLabel === null
    this.notebookButton.hidden = hidden || this.chapterMode
    this.zoomControls.hidden = hidden || this.notebookOpen
  }

  /** Chapter 2 has no notebook and no scene 1 HUD controls. */
  setChapterMode(on: boolean): void {
    this.chapterMode = on
    this.hint.classList.remove('is-done')
    if (on) this.setReach([])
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
        ? 'Left thumb walks · Drag to look around · Tap a thing to go to it · Pinch to zoom'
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
    this.reach.remove()
    this.notebookButton.remove()
    this.zoomControls.remove()
  }

  get hasOpenNotebook(): boolean {
    return this.notebookOpen
  }
}
