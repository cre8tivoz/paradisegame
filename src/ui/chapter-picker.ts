/** One way into the game. */
export interface ChapterChoice {
  readonly text: string
  readonly open: () => void
}

/**
 * A small card at the start for going straight to a later chapter. It never
 * blocks play: walking off, or talking to anyone, puts it away. On a phone the
 * list stays folded behind one button, so it isn't in the way of a tap.
 */
export class ChapterPicker {
  private readonly el = document.createElement('div')

  constructor(parent: HTMLElement, choices: readonly ChapterChoice[]) {
    this.el.className = 'chapter-picker'
    this.el.setAttribute('role', 'group')
    this.el.setAttribute('aria-label', 'Chapters')
    const more = document.createElement('button')
    more.type = 'button'
    more.className = 'chapter-more'
    more.textContent = 'Chapters'
    more.setAttribute('aria-expanded', 'false')
    more.addEventListener('click', () => {
      more.setAttribute('aria-expanded', String(this.el.classList.toggle('is-open')))
    })
    for (const { text, open } of choices) {
      const element = document.createElement('button')
      element.type = 'button'
      element.textContent = text
      element.classList.toggle('chapter-continue', text.startsWith('Continue'))
      element.addEventListener('click', () => {
        this.dismiss()
        open()
      })
      this.el.append(element)
    }
    this.el.append(more)
    parent.append(this.el)
  }

  dismiss(): void {
    this.el.remove()
  }

  dispose(): void {
    this.el.remove()
  }
}
