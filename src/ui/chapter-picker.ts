/** One way into the game. */
export interface ChapterChoice {
  readonly text: string
  readonly open: () => void
}

/**
 * A small card at the start for going straight to a later chapter. It never
 * blocks play: walking off, or talking to anyone, puts it away.
 */
export class ChapterPicker {
  private readonly el = document.createElement('div')

  constructor(parent: HTMLElement, choices: readonly ChapterChoice[]) {
    this.el.className = 'chapter-picker'
    this.el.setAttribute('role', 'group')
    this.el.setAttribute('aria-label', 'Chapters')
    for (const { text, open } of choices) {
      const element = document.createElement('button')
      element.type = 'button'
      element.textContent = text
      element.addEventListener('click', () => {
        this.dismiss()
        open()
      })
      this.el.append(element)
    }
    parent.append(this.el)
  }

  dismiss(): void {
    this.el.remove()
  }

  dispose(): void {
    this.el.remove()
  }
}
