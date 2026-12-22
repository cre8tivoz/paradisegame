/**
 * A small card at the start for carrying on with Chapter 2. It never blocks
 * play: walking off, or talking to anyone, puts it away.
 */
export class ChapterPicker {
  private readonly el = document.createElement('div')

  /**
   * @param saved There is Chapter 2 progress to go back to.
   * @param finished Chapter 1 has been played through before.
   */
  constructor(parent: HTMLElement, saved: boolean, finished: boolean, open: (fromTheTop: boolean) => void) {
    this.el.className = 'chapter-picker'
    this.el.setAttribute('role', 'group')
    this.el.setAttribute('aria-label', 'Chapters')
    const button = (text: string, act: () => void): void => {
      const element = document.createElement('button')
      element.type = 'button'
      element.textContent = text
      element.addEventListener('click', () => {
        this.dismiss()
        act()
      })
      this.el.append(element)
    }
    if (saved) button('Continue Chapter 2', () => open(false))
    button(saved ? 'Restart Chapter 2' : finished ? 'Start Chapter 2' : 'Skip to Chapter 2', () => open(true))
    parent.append(this.el)
  }

  dismiss(): void {
    this.el.remove()
  }

  dispose(): void {
    this.el.remove()
  }
}
