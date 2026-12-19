/**
 * Small sound panel: mute toggle and volume slider.
 *
 * Both controls are native buttons and inputs, so they work with pointer,
 * touch and keyboard: Tab moves focus, Space or Enter toggles mute, and the
 * arrow keys change volume. The choice is stored separately from the case
 * save so it survives a new game and a scene boundary.
 */

export interface SoundState {
  readonly muted: boolean
  readonly volume: number
}

export interface SoundControlCallbacks {
  onChange: (state: SoundState) => void
}

const STORAGE_KEY = 'paradise-lodge.sound'
const STORAGE_VERSION = 1
const VOLUME_STEP = 5
const DEFAULT_STATE: SoundState = { muted: false, volume: 100 }

export class SoundControls {
  private readonly root: HTMLDivElement
  private readonly muteButton: HTMLButtonElement
  private readonly slider: HTMLInputElement
  private readonly valueEl: HTMLOutputElement
  private readonly callbacks: SoundControlCallbacks
  private state: SoundState

  constructor(hudRoot: HTMLElement, callbacks: SoundControlCallbacks) {
    this.callbacks = callbacks
    this.state = readSoundState()

    this.root = document.createElement('div')
    this.root.id = 'sound-controls'
    this.root.className = 'sound-controls'
    this.root.setAttribute('role', 'group')
    this.root.setAttribute('aria-label', 'Sound')

    this.muteButton = document.createElement('button')
    this.muteButton.id = 'sound-mute'
    this.muteButton.className = 'sound-button'
    this.muteButton.type = 'button'
    this.muteButton.addEventListener('click', () => {
      this.update({ muted: !this.state.muted, volume: this.state.volume })
    })

    const label = document.createElement('label')
    label.className = 'sound-label'
    label.htmlFor = 'sound-volume'
    label.textContent = 'Volume'

    this.slider = document.createElement('input')
    this.slider.id = 'sound-volume'
    this.slider.className = 'sound-volume'
    this.slider.type = 'range'
    this.slider.min = '0'
    this.slider.max = '100'
    this.slider.step = String(VOLUME_STEP)
    this.slider.addEventListener('input', () => {
      this.update({
        muted: this.state.muted,
        volume: normalizeVolume(this.slider.valueAsNumber),
      })
    })

    this.valueEl = document.createElement('output')
    this.valueEl.id = 'sound-volume-value'
    this.valueEl.className = 'sound-value'
    this.valueEl.setAttribute('for', 'sound-volume')

    this.root.append(this.muteButton, label, this.slider, this.valueEl)
    hudRoot.appendChild(this.root)

    this.render()
    this.callbacks.onChange(this.state)
  }

  get settings(): SoundState {
    return this.state
  }

  /** Hide while the notebook or ending owns the screen. */
  setHidden(hidden: boolean): void {
    this.root.hidden = hidden
    if (hidden && this.root.contains(document.activeElement)) {
      ;(document.activeElement as HTMLElement).blur()
    }
  }

  dispose(): void {
    this.root.remove()
  }

  private update(next: SoundState): void {
    this.state = next
    this.render()
    writeSoundState(next)
    this.callbacks.onChange(next)
  }

  private render(): void {
    const { muted, volume } = this.state
    this.muteButton.textContent = muted ? 'Unmute' : 'Mute'
    this.muteButton.setAttribute('aria-pressed', muted ? 'true' : 'false')
    this.muteButton.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound')
    this.slider.value = String(volume)
    this.valueEl.textContent = `${volume}%`
  }
}

function normalizeVolume(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_STATE.volume
  }
  const clamped = Math.min(100, Math.max(0, value))
  return Math.round(clamped / VOLUME_STEP) * VOLUME_STEP
}

function readSoundState(): SoundState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === null) {
      return DEFAULT_STATE
    }
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) {
      return DEFAULT_STATE
    }
    const data = parsed as Record<string, unknown>
    if (
      data.version !== STORAGE_VERSION ||
      typeof data.muted !== 'boolean' ||
      typeof data.volume !== 'number'
    ) {
      return DEFAULT_STATE
    }
    return { muted: data.muted, volume: normalizeVolume(data.volume) }
  } catch {
    return DEFAULT_STATE
  }
}

function writeSoundState(state: SoundState): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: STORAGE_VERSION, muted: state.muted, volume: state.volume }),
    )
  } catch {
    // Storage can be blocked or full. The control still works for this session.
  }
}
