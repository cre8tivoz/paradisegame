import { gsap } from 'gsap'
import { asset } from '../core/asset.ts'

/** Everything Chapter 2 lays over the picture: captions, papers, the fade and the car. */

export type Paper = 'record' | 'complaint'

export interface Trip {
  readonly id: string
  readonly name: string
  readonly detail: string
}

const RECORD = `
  <div class="c2-record-sheet">
    <p class="c2-record-kicker">Victoria Police &mdash; Criminal Record</p>
    <div class="c2-record-body">
      <figure class="c2-record-photo">
        <img src="${asset('textures/victor-record.jpg')}" alt="V. Rakov, 1993" width="1024" height="1024" />
        <figcaption>V. Rakov &middot; 1993</figcaption>
      </figure>
      <dl class="c2-record-fields">
        <div><dt>Name</dt><dd>Victor Rakov</dd></div>
        <div><dt>Born</dt><dd>1946</dd></div>
        <div><dt>Record</dt><dd>Assault. Armed robbery.</dd></div>
        <div><dt>Released</dt><dd>1993</dd></div>
        <div><dt>Associate</dt><dd>Crystal. Complaint withdrawn, 1993.</dd></div>
      </dl>
    </div>
    <button type="button" class="c2-record-close" id="c2-record-close">Close record</button>
  </div>
`

const COMPLAINT = `
  <div class="c2-complaint-sheet">
    <p class="c2-complaint-kicker">Victoria Police &mdash; Statement of Complaint</p>
    <dl class="c2-complaint-fields">
      <div><dt>Complainant</dt><dd>Crystal</dd></div>
      <div><dt>Other party</dt><dd>Victor Rakov</dd></div>
      <div><dt>Date</dt><dd>14 August 1993</dd></div>
      <div><dt>Place</dt><dd>Mahoney's Bar, Fitzroy Street</dd></div>
      <div><dt>Witness</dt><dd>Barman on duty</dd></div>
      <div><dt>Outcome</dt><dd>Withdrawn 16 August 1993. No charges.</dd></div>
    </dl>
    <blockquote class="c2-complaint-statement">&ldquo;He'd been drinking at the bar. He said I owed him. He took my arm and twisted it behind my back. The barman pulled him off me. I don't want to take it further.&rdquo;</blockquote>
    <button type="button" class="c2-complaint-close" id="c2-complaint-close">Close statement</button>
  </div>
`

export class Overlays {
  private readonly top = document.createElement('div')
  private readonly caption = document.createElement('div')
  private readonly goal = document.createElement('p')
  private readonly papers: Readonly<Record<Paper, HTMLDivElement>>
  private readonly map: HTMLDivElement
  private readonly fade = document.createElement('div')
  private timeline: gsap.core.Timeline | undefined = undefined
  private showing: Paper | 'map' | null = null
  private readonly onClose: () => void

  /** `onClose` runs whenever a paper or the map is put away without a choice. */
  constructor(hud: HTMLElement, onClose: () => void) {
    this.onClose = onClose
    this.top.className = 'c2-top'
    this.caption.className = 'c2-location'
    this.goal.className = 'c2-goal'
    this.goal.setAttribute('aria-live', 'polite')
    this.top.append(this.caption, this.goal)
    this.papers = {
      record: sheet('c2-record', 'V. Rakov criminal record', RECORD),
      complaint: sheet('c2-complaint', 'Crystal 1993 complaint', COMPLAINT),
    }
    this.map = sheet('c2-map', 'Where to?', '')
    for (const paper of Object.values(this.papers)) paper.querySelector('button')!.addEventListener('click', () => this.close())
    this.fade.className = 'c2-fade'
    this.fade.setAttribute('aria-hidden', 'true')
    hud.append(this.top, this.papers.record, this.papers.complaint, this.map, this.fade)
  }

  get open(): Paper | 'map' | null {
    return this.showing
  }

  setCaption(html: string): void {
    if (this.caption.innerHTML !== html) this.caption.innerHTML = html
  }

  setGoal(text: string): void {
    if (this.goal.textContent !== text) this.goal.textContent = text
  }

  /*
   * No button is focused when a paper opens: the Space that ended the last
   * line of talk would be released on it, and put the paper straight away.
   */
  show(paper: Paper): void {
    this.reveal(paper, this.papers[paper])
  }

  /** The car: pick somewhere to go. */
  showTrips(trips: readonly Trip[], go: (id: string) => void): void {
    const card = document.createElement('div')
    card.className = 'c2-map-sheet'
    const title = document.createElement('p')
    title.className = 'c2-map-title'
    title.textContent = 'Where to?'
    card.append(title)
    for (const trip of trips) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'c2-trip'
      button.dataset.place = trip.id
      const detail = document.createElement('small')
      detail.textContent = trip.detail
      button.append(trip.name, detail)
      button.addEventListener('click', () => {
        this.hide()
        go(trip.id)
      })
      card.append(button)
    }
    const stay = document.createElement('button')
    stay.type = 'button'
    stay.className = 'c2-stay'
    stay.textContent = 'Stay here'
    stay.addEventListener('click', () => this.close())
    card.append(stay)
    this.map.replaceChildren(card)
    this.reveal('map', this.map)
  }

  close(): void {
    if (this.showing === null) return
    this.hide()
    this.onClose()
  }

  /** Go to black, change everything, and come back. */
  through(change: () => void | Promise<void>, done: () => void): void {
    this.hide()
    this.timeline?.kill()
    this.fade.classList.add('is-out')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const lift = (): void => {
      if (!this.fade.isConnected) return
      this.timeline = gsap.timeline().to(this.fade, {
        autoAlpha: 0,
        duration: reduced ? 0.15 : 0.5,
        ease: 'power2.out',
        onComplete: () => this.fade.classList.remove('is-out'),
      })
      done()
    }
    this.timeline = gsap
      .timeline()
      .fromTo(this.fade, { autoAlpha: 0 }, { autoAlpha: 1, duration: reduced ? 0.12 : 0.45, ease: 'power2.out' })
      .to(this.fade, {
        autoAlpha: 1,
        duration: reduced ? 0.1 : 0.3,
        onComplete: () => {
          void Promise.resolve(change()).then(lift, (error: unknown) => {
            console.error('Could not get there', error)
            lift()
          })
        },
      })
  }

  dispose(): void {
    this.timeline?.kill()
    gsap.killTweensOf(this.fade)
    for (const element of [this.top, this.papers.record, this.papers.complaint, this.map, this.fade]) element.remove()
  }

  private reveal(name: Paper | 'map', element: HTMLElement): void {
    this.hide()
    this.showing = name
    element.classList.add('is-open')
    element.setAttribute('aria-hidden', 'false')
    element.inert = false
  }

  private hide(): void {
    this.showing = null
    for (const element of [this.papers.record, this.papers.complaint, this.map]) {
      element.classList.remove('is-open')
      element.setAttribute('aria-hidden', 'true')
      element.inert = true
    }
  }
}

function sheet(className: string, label: string, html: string): HTMLDivElement {
  const element = document.createElement('div')
  element.className = className
  element.setAttribute('role', 'dialog')
  element.setAttribute('aria-label', label)
  element.setAttribute('aria-hidden', 'true')
  element.inert = true
  element.innerHTML = html
  return element
}
