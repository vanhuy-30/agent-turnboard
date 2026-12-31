import { t, type Lang, type Row } from '@turnboard/core'

const COLORS = ['#c8432f', '#2a6fb0', '#8a4a9e', '#2f8455', '#c07a1c', '#1f8a94', '#b8477c', '#5b61b8']

/** Everything there is to read about what a session waits for. */
export function describe(lang: Lang, row: Row): string {
  if (row.turn === 'needs_permission') {
    return row.waitingTool ? t(lang, 'ui.wants_tool', { tool: row.waitingTool }) : t(lang, 'ui.wants_permission')
  }
  if (row.turn === 'interrupted') return t(lang, 'ui.cut_off')
  if (row.excerpt) return row.excerpt
  return t(lang, row.turn === 'asking' ? 'ui.has_choices' : 'ui.finished')
}

export const lastParagraph = (text: string) => text.trim().split(/\n\s*\n/).at(-1)!

export function hash(text: string): number {
  let h = 0
  for (const c of text) h = (h * 31 + c.codePointAt(0)!) >>> 0
  return h
}

export const projectColor = (project: string) => COLORS[hash(project) % COLORS.length]!

export const clock = (at: number) => {
  const d = new Date(at)
  return [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':')
}

export const resumeCommand = (row: Row) => `cd '${row.cwd.replaceAll("'", `'\\''`)}' && claude --resume ${row.sessionId}`
