import { asset } from '../core/asset.ts'
import { emit, on } from '../core/events.ts'
import { WINDOWS } from '../materials/textures.ts'
import type { CaseFile } from './casefile.ts'
import { type Pair, pairOf } from './casework.ts'
import type { EvidenceDef } from './evidence.ts'

/**
 * Miller's notebook. DOM and CSS over the canvas. No framework.
 *
 * It holds knowledge from examines, not inventory. Open with N, close with N
 * or Esc. While it is open the game loop still runs, but main stops driving
 * movement and examine so Miller is not walking through a wall with a book up.
 */
export class Notebook {
  private readonly root: HTMLElement
  private readonly panel: HTMLDivElement
  private readonly list: HTMLUListElement
  private readonly detail: HTMLDivElement
  private readonly caseFile: CaseFile
  private readonly unsubscribes: Array<() => void> = []

  private open = false
  private selectedId: string | undefined = undefined
  /** From Chapter 3 on, two things can be set side by side. */
  private comparing = false
  /** What is waiting for something to be held up against it. */
  private firstId: string | undefined = undefined
  /** Two things that belong together have been found. */
  onPair: ((pair: Pair) => void) | undefined = undefined
  /** He has seen enough and wants the notebook shut. */
  onDone: (() => void) | undefined = undefined

  constructor(hudRoot: HTMLElement, caseFile: CaseFile) {
    this.root = hudRoot
    this.caseFile = caseFile

    this.panel = document.createElement('div')
    this.panel.className = 'notebook'
    this.panel.setAttribute('role', 'dialog')
    this.panel.setAttribute('aria-label', 'Case file')
    this.panel.setAttribute('aria-hidden', 'true')
    this.panel.inert = true
    this.panel.tabIndex = -1

    const header = document.createElement('header')
    header.className = 'notebook-header'
    const title = document.createElement('h1')
    title.textContent = 'Case file'
    const hint = document.createElement('p')
    hint.textContent = isTouch()
      ? 'Tap Notebook or Close to close'
      : 'N close · arrows select · Esc close'
    header.append(title, hint)

    this.list = document.createElement('ul')
    this.list.className = 'notebook-list'

    this.detail = document.createElement('div')
    this.detail.className = 'notebook-detail'

    const body = document.createElement('div')
    body.className = 'notebook-body'
    body.append(this.list, this.detail)

    this.panel.append(header, body)
    this.root.appendChild(this.panel)

    this.unsubscribes.push(
      on('evidence:filed', () => {
        this.refresh()
      }),
    )

    this.refresh()
  }

  get isOpen(): boolean {
    return this.open
  }

  setComparing(on: boolean): void {
    this.comparing = on
    this.firstId = undefined
    this.selectedId = undefined
    this.refresh()
  }

  toggle(): void {
    if (this.open) {
      this.close()
      return
    }
    this.show()
  }

  show(): void {
    if (this.open) {
      return
    }
    this.open = true
    this.panel.classList.add('is-open')
    this.panel.setAttribute('aria-hidden', 'false')
    this.panel.inert = false
    // Free the cursor so the list is clickable. N or Esc closes.
    if (document.pointerLockElement != null && typeof document.exitPointerLock === 'function') {
      document.exitPointerLock()
    }
    this.refresh()
    this.focusSelected()
    emit('casefile:open', {})
  }

  close(): void {
    if (!this.open) {
      return
    }
    this.open = false
    this.firstId = undefined
    this.panel.classList.remove('is-open')
    this.panel.setAttribute('aria-hidden', 'true')
    this.panel.inert = true
    if (this.panel.contains(document.activeElement)) {
      ;(document.activeElement as HTMLElement).blur()
    }
    emit('casefile:close', {})
  }

  /** Move selection in the filed list. */
  moveSelection(delta: number): void {
    const entries = this.entries()
    if (entries.length === 0) {
      return
    }
    const current = entries.findIndex((entry) => entry.id === this.selectedId)
    const next = current < 0 ? 0 : clampIndex(current + delta, entries.length)
    this.select(entries[next].id)
    this.focusSelected()
  }

  /** Pick the selected entry again, for Enter on the notebook. */
  activateSelection(): void {
    if (!this.open || this.selectedId === undefined) {
      return
    }
    this.select(this.selectedId)
    this.focusSelected()
  }

  focusSelected(): void {
    if (!this.open) {
      return
    }
    const selected = this.list.querySelector<HTMLElement>('.is-selected')
    if (selected !== null) {
      selected.focus({ preventScroll: true })
    } else {
      this.panel.focus({ preventScroll: true })
    }
  }

  /** By Monday there is a lot in here, so the newest comes first. */
  private entries(): EvidenceDef[] {
    const entries = this.caseFile.list()
    return this.comparing ? entries.reverse() : entries
  }

  refresh(): void {
    const entries = this.entries()
    this.list.replaceChildren()

    if (entries.length === 0) {
      const empty = document.createElement('li')
      empty.className = 'notebook-empty'
      empty.textContent = 'Nothing filed.'
      this.list.appendChild(empty)
      this.selectedId = undefined
      this.renderDetail(undefined)
      return
    }

    if (this.selectedId === undefined || !entries.some((e) => e.id === this.selectedId)) {
      this.selectedId = entries[0].id
    }

    for (const entry of entries) {
      const item = document.createElement('li')
      item.className = 'notebook-item'
      if (entry.id === this.selectedId) {
        item.classList.add('is-selected')
      }
      if (entry.id === this.firstId) item.classList.add('is-first')
      item.textContent = entry.label
      item.tabIndex = 0
      item.addEventListener('click', () => {
        this.select(entry.id)
      })
      // Items are focusable, so let Enter pick them like a click and keep
      // focus on the picked item after the list re-renders.
      item.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          this.select(entry.id)
          this.list.querySelector<HTMLElement>('.is-selected')?.focus()
        }
      })
      this.list.appendChild(item)
    }

    this.panel.classList.toggle('is-comparing', this.firstId !== undefined)
    const chosen = entries.find((entry) => entry.id === this.selectedId)
    const first = entries.find((entry) => entry.id === this.firstId)
    if (first !== undefined) this.renderPair(first, chosen === first ? undefined : chosen)
    else this.renderDetail(chosen)
  }

  private select(id: string): void {
    this.selectedId = id
    this.refresh()
    this.detail.scrollTop = 0
  }

  private renderDetail(entry: EvidenceDef | undefined): void {
    this.detail.replaceChildren()
    if (entry === undefined) {
      return
    }

    this.panel.classList.remove('is-matched')
    const label = document.createElement('h2')
    label.textContent = entry.label

    const look = document.createElement('p')
    look.className = 'notebook-look'
    look.textContent = entry.look

    const examine = document.createElement('p')
    examine.className = 'notebook-examine'
    examine.textContent = entry.examine

    this.detail.append(label, look, examine)

    /*
     * The document itself, for the clues that are one.
     *
     * An <img> rather than the three.js texture, because this is DOM over the
     * canvas like the rest of the HUD and the browser already has the file
     * cached from the world loading it. The same window the props use is applied
     * with object-position, so the notebook and the world agree on which part of
     * the source is the thing.
     */
    if (entry.image !== undefined) {
      const [x0, y0, x1, y1] = WINDOWS[entry.image]
      const shot = document.createElement('div')
      shot.className = 'notebook-image'
      const img = document.createElement('img')
      img.src = asset(`textures/${entry.image}.jpg`)
      img.alt = ''
      // Scale the source up so the window fills the frame, then slide it.
      img.style.width = `${100 / (x1 - x0)}%`
      img.style.height = `${100 / (y1 - y0)}%`
      img.style.marginLeft = `${(-x0 * 100) / (x1 - x0)}%`
      img.style.marginTop = `${(-y0 * 100) / (y1 - y0)}%`
      shot.appendChild(img)
      this.detail.append(shot)
    }
    if (this.comparing) {
      this.detail.append(
        button('Compare with…', () => {
          this.firstId = entry.id
          this.refresh()
        }),
      )
    }
    if (entry.art !== undefined) this.detail.append(artOf(entry.art))
  }

  /** Two things side by side, or one and a space for the other. */
  private renderPair(first: EvidenceDef, second: EvidenceDef | undefined): void {
    const back = button(second === undefined ? 'Cancel' : 'Put them back', () => {
      this.firstId = undefined
      this.refresh()
    })
    const pair = second === undefined ? undefined : pairOf(first.id, second.id)
    this.panel.classList.toggle('is-matched', pair !== undefined)
    const verdict = document.createElement('p')
    verdict.className = 'notebook-verdict'
    verdict.setAttribute('aria-live', 'polite')
    verdict.textContent = second === undefined ? `Pick something to hold up against: ${first.label.toLowerCase()}.` : (pair?.verdict ?? "Nothing there that ties one to the other.")
    this.detail.replaceChildren(verdict)
    if (second === undefined) {
      this.detail.append(back)
      return
    }
    const sides = document.createElement('div')
    sides.className = 'notebook-pair'
    for (const entry of [first, second]) {
      const side = document.createElement('figure')
      const caption = document.createElement('figcaption')
      caption.textContent = entry.label
      const art = pair?.art[entry.id] ?? entry.art
      if (art !== undefined) side.append(artOf(art))
      else {
        const text = document.createElement('p')
        text.textContent = entry.examine
        side.append(text)
      }
      side.append(caption)
      sides.append(side)
    }
    // Tall things go side by side even on a phone. Wide ones go one over the other.
    const box = sides.querySelector('svg')?.viewBox.baseVal
    sides.classList.toggle('is-tall', box !== undefined && box.height > box.width)
    this.detail.append(sides)
    if (pair === undefined) {
      this.detail.append(back)
      return
    }
    this.detail.append(button('Show Moretti', () => this.onDone?.()))
    this.onPair?.(pair)
  }

  dispose(): void {
    for (const off of this.unsubscribes) {
      off()
    }
    this.unsubscribes.length = 0
    this.panel.remove()
  }
}

function artOf(markup: string): HTMLDivElement {
  const art = document.createElement('div')
  art.className = 'notebook-art'
  art.innerHTML = markup
  return art
}

function button(text: string, act: () => void): HTMLButtonElement {
  const element = document.createElement('button')
  element.type = 'button'
  element.className = 'notebook-act'
  element.textContent = text
  element.addEventListener('click', act)
  return element
}

function isTouch(): boolean {
  return window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0
}

function clampIndex(value: number, length: number): number {
  if (length <= 0) {
    return 0
  }
  return ((value % length) + length) % length
}
