import { isWaiting } from './session'
import type { Session, Turn } from './types'

const OLD_AFTER_MS = 7 * 86_400_000

export type Row = {
  sessionId: string
  title: string
  project: string
  cwd: string
  turn: Turn
  alive: boolean
  since: number
  excerpt: string | null
  waitingTool: string | null
}
export type Board = { waiting: Row[]; old: Row[]; working: Row[] }

export function buildBoard(sessions: Session[], now: number): Board {
  const board: Board = { waiting: [], old: [], working: [] }
  const byWait = [...sessions].sort((a, b) => Number(isUrgent(b.turn)) - Number(isUrgent(a.turn)) || a.since - b.since)
  for (const s of byWait) {
    if (!isShown(s)) continue
    if (s.turn === 'working') board.working.push(toRow(s))
    else if (s.turn === 'done_unseen' && now - s.since > OLD_AFTER_MS) board.old.push(toRow(s))
    else board.waiting.push(toRow(s))
  }
  return board
}

function isUrgent(turn: Turn): boolean {
  return isWaiting(turn) && turn !== 'done_unseen'
}

function isShown({ kind, turn }: Session): boolean {
  if (turn === 'seen' || kind === 'subagent' || kind === 'headless') return false
  return kind !== 'scheduled' || isUrgent(turn)
}

function toRow(s: Session): Row {
  const project = projectOf(s.cwd)
  const { sessionId, cwd, turn, alive, since, excerpt, waitingTool } = s
  return { sessionId, title: s.title ?? `${project} ${clock(s.startedAt)}`, project, cwd, turn, alive, since, excerpt, waitingTool }
}

function projectOf(cwd: string): string {
  const repo = cwd.replace(/\/\.claude\/worktrees\/.*$/, '')
  return repo.split('/').findLast(Boolean) ?? cwd
}

function clock(at: number): string {
  const d = new Date(at)
  return [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':')
}
