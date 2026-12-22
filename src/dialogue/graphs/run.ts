import type { DialogueGraph, DialogueNode } from '../graph.ts'

export type Line = readonly [speaker: string, line: string]

/** Lines one after another. */
export function run(id: string, lines: readonly Line[]): DialogueGraph {
  const nodes: Record<string, DialogueNode> = {}
  lines.forEach(([speaker, line], i) => {
    const key = `l${i + 1}`
    nodes[key] = { id: key, speaker, line, ...(i < lines.length - 1 ? { next: `l${i + 2}` } : {}) }
  })
  return { id, start: 'l1', nodes }
}

/** The same, for part of a longer talk: `into` is where it goes on. */
export function strand(key: string, lines: readonly Line[], into?: string): Record<string, DialogueNode> {
  const nodes: Record<string, DialogueNode> = {}
  lines.forEach(([speaker, line], i) => {
    const id = i === 0 ? key : `${key}${i + 1}`
    const next = i < lines.length - 1 ? `${key}${i + 2}` : into
    nodes[id] = { id, speaker, line, ...(next === undefined ? {} : { next }) }
  })
  return nodes
}
