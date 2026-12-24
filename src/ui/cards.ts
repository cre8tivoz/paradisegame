/**
 * White words on black, one card after another: the opening and the credits.
 *
 * A tap, a click, Space or Enter goes on to the next card. Escape goes to the
 * end. Nothing behind the cards hears any of it. Timed by the clock and faded
 * by CSS, so a slow first few frames of the game can't stretch it out.
 */

export interface Card {
  /** Small, above the rest. */
  readonly over?: string
  readonly lines: readonly string[]
  /** Small, below the rest. */
  readonly under?: readonly string[]
  /** How long it stays up, in seconds, if nobody goes on sooner. */
  readonly hold: number
  /** With buttons, the card waits for one of them. */
  readonly buttons?: readonly { readonly text: string; readonly act: () => void }[]
}

const NEXT = ['Space', 'Enter', 'NumpadEnter', 'ArrowRight']

export class Cards {
  readonly el = document.createElement('div')
  private readonly body = document.createElement('div')
  private readonly hint = document.createElement('p')
  private readonly cards: readonly Card[]
  private readonly onDone: () => void
  private readonly fade = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.15 : 0.8
  private timer = 0
  private index = 0
  private begun = false
  private leaving = false
  private over = false

  /** `onDone` runs once the last card has gone, unless that card has buttons. */
  constructor(parent: HTMLElement, label: string, cards: readonly Card[], onDone: () => void = () => undefined) {
    this.cards = cards
    this.onDone = onDone
    this.el.className = 'cards'
    this.el.setAttribute('role', 'group')
    this.el.setAttribute('aria-label', label)
    this.body.className = 'cards-body'
    this.body.setAttribute('aria-live', 'polite')
    this.hint.className = 'cards-hint'
    this.hint.textContent = window.matchMedia('(pointer: coarse)').matches ? 'Tap to continue' : 'Click or press Space to continue'
    this.el.append(this.body, this.hint)
    parent.append(this.el)
    this.el.addEventListener('click', this.next)
    window.addEventListener('keydown', this.handleKey, { capture: true })
  }

  /** Only black until this is called. */
  start(): this {
    if (!this.begun && !this.leaving && !this.over) {
      this.begun = true
      this.show(0)
    }
    return this
  }

  /** Take the cards away. `onDone` does not run. */
  dispose(): void {
    if (this.over) return
    this.stop()
    this.el.remove()
  }

  private get waiting(): boolean {
    return this.cards[this.index]?.buttons !== undefined
  }

  /** No more keys, no more timing. The black stays. */
  private stop(): void {
    this.over = true
    window.clearTimeout(this.timer)
    window.removeEventListener('keydown', this.handleKey, { capture: true })
  }

  private show(index: number): void {
    const card = this.cards[index]
    if (card === undefined) {
      this.stop()
      this.onDone()
      return
    }
    this.index = index
    this.leaving = false
    const paragraph = (text: string, className: string): HTMLParagraphElement => {
      const p = document.createElement('p')
      p.className = className
      p.textContent = text
      return p
    }
    this.body.replaceChildren(
      ...(card.over === undefined ? [] : [paragraph(card.over, 'cards-small')]),
      ...card.lines.map((text) => paragraph(text, 'cards-line')),
      ...(card.under ?? []).map((text) => paragraph(text, 'cards-small')),
    )
    if (card.buttons !== undefined) {
      const row = document.createElement('div')
      row.className = 'c4-end-buttons'
      for (const { text, act } of card.buttons) {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = text
        button.addEventListener('click', act)
        row.append(button)
      }
      this.body.append(row)
    }
    this.hint.hidden = card.buttons !== undefined
    // Read, so that the new words start from clear.
    void this.body.offsetWidth
    this.body.style.transition = `opacity ${this.fade}s ease-in-out 0.2s`
    this.body.style.opacity = '1'
    if (card.buttons === undefined) this.after(0.2 + this.fade + card.hold, () => this.leave(this.index + 1))
  }

  private leave(to: number): void {
    if (this.leaving || this.over) return
    this.leaving = true
    const out = this.fade * 0.6
    this.body.style.transition = `opacity ${out}s ease-in`
    this.body.style.opacity = '0'
    this.after(out, () => this.show(to))
  }

  private after(seconds: number, then: () => void): void {
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(then, seconds * 1000)
  }

  private readonly next = (): void => {
    if (this.begun && !this.waiting) this.leave(this.index + 1)
  }

  private readonly handleKey = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.code === 'Tab' || this.waiting) return
    event.preventDefault()
    event.stopPropagation()
    if (event.repeat) return
    // To the end: the last card if it has buttons, or past it if not.
    if (event.code === 'Escape') this.leave(this.cards.at(-1)?.buttons === undefined ? this.cards.length : this.cards.length - 1)
    else if (NEXT.includes(event.code)) this.next()
  }
}
