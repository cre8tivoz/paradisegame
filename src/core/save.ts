import { type Chapter4Save, isChapter4Save } from '../chapter4/story.ts'
import { type Chapter3Save, isChapter3Save } from '../chapter3/story.ts'
import { type Chapter2Save, isChapter2Save } from '../chapter2/story.ts'

/**
 * Save data written on a scene boundary.
 *
 * Which scenes are finished, which evidence is filed, and how far into
 * Chapter 2 Miller has got. The game always opens on scene 1; the title screen
 * offers to carry on from here.
 */

export type SceneId = 'scene1'

export interface SaveData {
  readonly version: 1
  readonly current: SceneId
  readonly completed: readonly SceneId[]
  readonly evidence: readonly string[]
  /** Left out until something has happened in Chapter 2. */
  readonly chapter2?: Chapter2Save
  /** The same for Chapter 3. */
  readonly chapter3?: Chapter3Save
  /** And for Chapter 4. */
  readonly chapter4?: Chapter4Save
}

const KEY = 'paradise-lodge.save'
const VERSION = 1 as const

export class Save {
  read(): SaveData | undefined {
    try {
      const raw = localStorage.getItem(KEY)
      if (raw === null) {
        return undefined
      }
      const parsed: unknown = JSON.parse(raw)
      if (!isSaveData(parsed)) {
        return undefined
      }
      // A save from some other build must not lose the scene 1 record with it.
      const { chapter2, chapter3, chapter4, ...scenes } = parsed
      return { ...scenes, ...(isChapter2Save(chapter2) ? { chapter2 } : {}), ...(isChapter3Save(chapter3) ? { chapter3 } : {}), ...(isChapter4Save(chapter4) ? { chapter4 } : {}) }
    } catch {
      return undefined
    }
  }

  write(data: SaveData): void {
    // Storage can be blocked or full (private browsing, quota). A failed save
    // must not stop the scene from finishing.
    try {
      localStorage.setItem(KEY, JSON.stringify(data))
    } catch {
      // Nothing to do: the run carries on without a save.
    }
  }

  /** Mark a scene finished and persist the current case file. */
  completeScene(id: SceneId, evidenceIds: readonly string[]): SaveData {
    const existing = this.read()
    const completed = new Set<SceneId>(existing?.completed ?? [])
    completed.add(id)
    const data: SaveData = {
      version: VERSION,
      current: id,
      completed: [...completed],
      evidence: [...evidenceIds],
    }
    this.write(data)
    return data
  }

  /** Progress through Chapter 2. Finishing scene 1 again starts it afresh. */
  writeChapter2(progress: Chapter2Save): void {
    const existing = this.read()
    this.write({ version: VERSION, current: 'scene1', completed: existing?.completed ?? [], evidence: existing?.evidence ?? [], chapter2: progress })
  }

  /** Progress through Chapter 3. Playing Chapter 2 again starts it afresh. */
  writeChapter3(progress: Chapter3Save): void {
    const existing = this.read()
    this.write({
      version: VERSION, current: 'scene1', completed: existing?.completed ?? [], evidence: existing?.evidence ?? [],
      ...(existing?.chapter2 === undefined ? {} : { chapter2: existing.chapter2 }), chapter3: progress,
    })
  }

  /** Progress through Chapter 4. Playing an earlier chapter again starts it afresh. */
  writeChapter4(progress: Chapter4Save): void {
    const existing = this.read()
    this.write({
      version: VERSION, current: 'scene1', completed: existing?.completed ?? [], evidence: existing?.evidence ?? [],
      ...(existing?.chapter2 === undefined ? {} : { chapter2: existing.chapter2 }),
      ...(existing?.chapter3 === undefined ? {} : { chapter3: existing.chapter3 }), chapter4: progress,
    })
  }

  clear(): void {
    try {
      localStorage.removeItem(KEY)
    } catch {
      // Storage unavailable; nothing stored to clear.
    }
  }
}

function isSaveData(value: unknown): value is SaveData {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const v = value as Record<string, unknown>
  if (v.version !== 1 || v.current !== 'scene1') {
    return false
  }
  if (!Array.isArray(v.completed) || !Array.isArray(v.evidence)) {
    return false
  }
  return v.completed.every((id) => id === 'scene1') && v.evidence.every((id) => typeof id === 'string')
}
