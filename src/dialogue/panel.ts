import { on } from '../core/events.ts'
import type { DialogueRunner } from './runner.ts'
import type { DialogueNode } from './graph.ts'

/**
 * Dialogue panel. DOM over the canvas. Camera stays first person underneath.
 *
 * Linear lines advance with Space or F. Choices are 1..9. Esc cancels.
 * Pointer is freed while open so the player can click a choice.
 */
export class DialoguePanel {
  private readonly panel: HTMLDivElement
  private readonly speakerEl: HTMLParagraphElement
  private readonly lineEl: HTMLParagraphElement
  private readonly choicesEl: HTMLUListElement
  private readonly hintEl: HTMLParagraphElement
  private readonly runner: DialogueRunner
  private readonly unsubscribes: Array<() => void> = []

  private open = false

  constructor(hudRoot: HTMLElement, runner: DialogueRunner) {
    this.runner = runner

    this.panel = document.createElement('div')
    this.panel.className = 'dialogue'
    this.panel.setAttribute('role', 'dialog')
    this.panel.setAttribute('aria-label', 'Dialogue')
    this.panel.setAttribute('aria-hidden', 'true')
    this.panel.inert = true
    this.panel.tabIndex = -1

    this.speakerEl = document.createElement('p')
    this.speakerEl.className = 'dialogue-speaker'

    this.lineEl = document.createElement('p')
    this.lineEl.className = 'dialogue-line'

    this.choicesEl = document.createElement('ul')
    this.choicesEl.className = 'dialogue-choices'

    this.hintEl = document.createElement('p')
    this.hintEl.className = 'dialogue-hint'

    this.panel.append(this.speakerEl, this.lineEl, this.choicesEl, this.hintEl)
    this.panel.addEventListener('click', this.onPanelClick)
    hudRoot.appendChild(this.panel)

    runner.onNode = (node) => {
      if (node === undefined) {
        this.hide()
        return
      }
      this.render(node)
    }

    this.unsubscribes.push(
      on('dialogue:end', () => {
        this.hide()
      }),
    )

    window.addEventListener('keydown', this.onKeyDown)
  }

  get isOpen(): boolean {
    return this.open
  }

  dispose(): void {
    for (const off of this.unsubscribes) {
      off()
    }
    this.unsubscribes.length = 0
    this.runner.onNode = undefined
    window.removeEventListener('keydown', this.onKeyDown)
    this.panel.removeEventListener('click', this.onPanelClick)
    this.panel.remove()
  }

  private render(node: DialogueNode): void {
    const wasOpen = this.open
    this.open = true
    this.panel.classList.add('is-open')
    this.panel.setAttribute('aria-hidden', 'false')
    this.panel.inert = false
    if (document.pointerLockElement != null && typeof document.exitPointerLock === 'function') {
      document.exitPointerLock()
    }

    this.speakerEl.textContent = node.speaker
    this.lineEl.textContent = node.line
    this.choicesEl.replaceChildren()

    const choices = node.choices
    if (choices !== undefined && choices.length > 0) {
      for (let i = 0; i < choices.length; i += 1) {
        const choice = choices[i]
        const item = document.createElement('li')
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = `${i + 1}. ${choice.label}`
        button.addEventListener('click', () => {
          this.runner.choose(choice.id)
        })
        item.appendChild(button)
        this.choicesEl.appendChild(item)
      }
      this.hintEl.textContent = isTouch() ? 'Tap a choice' : '1-9 choose · Esc leave'
      // Move focus to the first choice whenever choices appear.
      const first = this.choicesEl.querySelector<HTMLButtonElement>('button')
      if (first !== null) {
        first.focus({ preventScroll: true })
      }
      return
    }

    // Keep focus out of removed choice buttons; the window-level key handler
    // still receives Space, F and Escape.
    if (wasOpen && this.panel.contains(document.activeElement)) {
      this.panel.focus({ preventScroll: true })
    }

    if (node.next !== undefined) {
      this.hintEl.textContent = isTouch() ? 'Tap to continue' : 'Space or F continue · Esc leave'
      return
    }

    this.hintEl.textContent = isTouch() ? 'Tap to close' : 'Space or F close · Esc leave'
  }

  /** Tapping the panel advances or closes a linear line. Choices use buttons. */
  private readonly onPanelClick = (event: MouseEvent): void => {
    if (!this.open) {
      return
    }
    const target = event.target as HTMLElement | null
    if (target?.closest('button') != null) {
      return
    }
    const node = this.runner.current
    if (node === undefined) {
      return
    }
    if (node.choices !== undefined && node.choices.length > 0) {
      return
    }
    this.runner.advance()
  }

  private hide(): void {
    this.open = false
    this.panel.classList.remove('is-open')
    this.panel.setAttribute('aria-hidden', 'true')
    this.panel.inert = true
    if (this.panel.contains(document.activeElement)) {
      ;(document.activeElement as HTMLElement).blur()
    }
    this.choicesEl.replaceChildren()
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.open) {
      return
    }
    // Let the sound control handle its own keys. Escape still leaves dialogue.
    const target = event.target
    if (
      event.code !== 'Escape' &&
      target instanceof Element &&
      target.closest('.sound-controls') !== null
    ) {
      return
    }
    if (event.code === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      this.runner.cancel()
      return
    }

    const node = this.runner.current
    if (node === undefined) {
      return
    }

    const choices = node.choices
    if (choices !== undefined && choices.length > 0) {
      const index = choiceIndex(event.code)
      if (index === undefined || index >= choices.length) {
        return
      }
      event.preventDefault()
      this.runner.choose(choices[index].id)
      return
    }

    if (event.code === 'Space' || event.code === 'KeyF') {
      event.preventDefault()
      this.runner.advance()
    }
  }
}

function isTouch(): boolean {
  return window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0
}

function choiceIndex(code: string): number | undefined {
  switch (code) {
    case 'Digit1':
    case 'Numpad1':
      return 0
    case 'Digit2':
    case 'Numpad2':
      return 1
    case 'Digit3':
    case 'Numpad3':
      return 2
    case 'Digit4':
    case 'Numpad4':
      return 3
    case 'Digit5':
    case 'Numpad5':
      return 4
    case 'Digit6':
    case 'Numpad6':
      return 5
    case 'Digit7':
    case 'Numpad7':
      return 6
    case 'Digit8':
    case 'Numpad8':
      return 7
    case 'Digit9':
    case 'Numpad9':
      return 8
    default:
      return undefined
  }
}
