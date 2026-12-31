import { classifyMessage, excerpt } from './message'
import type { LiveSession, Session, SessionEvent, Turn } from './types'

const POLLS_TO_BELIEVE = 2

export function isWaiting(turn: Turn): boolean {
  return turn !== 'working' && turn !== 'seen'
}

export function applyEvent(prev: Session | null, e: SessionEvent): Session {
  if (prev && e.at < prev.lastEventAt) return prev
  const base = prev ?? newSession(e.sessionId, e.cwd, e.at)
  const s: Session = {
    ...base,
    alive: e.type !== 'ended',
    kind: e.kind === 'unknown' ? base.kind : e.kind,
    hostSessionId: e.hostSessionId ?? base.hostSessionId,
    lastEventAt: e.at,
    pollMismatch: 0,
  }

  switch (e.type) {
    case 'started':
      return s
    case 'prompt':
      return toWorking({ ...s, heldQuestion: null }, e.at)
    case 'auto_prompt':
      return toWorking(holdQuestion(s), e.at)
    case 'permission_wait':
      return { ...turnTo(holdQuestion(s), 'needs_permission', e.at), waitingTool: e.tool ?? null }
    case 'question_wait':
      return { ...turnTo(holdQuestion(s), 'asking', e.at), waitingTool: e.tool ?? 'AskUserQuestion', excerpt: null }
    case 'tool_start':
      return e.fromSubagent ? s : toWorking(s, e.at)
    case 'tool_end':
      if (isPrompting(s) ? s.waitingTool !== null && s.waitingTool !== e.tool : e.fromSubagent) return s
      return toWorking(s, e.at)
    case 'stopped':
      return afterAnswer(s, e)
    case 'ended':
      return afterProcessGone(s, e.at)
  }
}

/**
 * Compares what the hooks told us with `claude agents`, which is the only sign of Esc, of a denied
 * permission and of a killed process. `now` is when that listing was requested.
 */
export function reconcile(known: Session[], live: LiveSession[], now: number): Session[] {
  const byId = new Map(live.map((l) => [l.sessionId, l]))
  const result = known.map((s) => {
    const l = byId.get(s.sessionId)
    byId.delete(s.sessionId)
    if (s.lastEventAt > now) return s
    return unlessSame(s, l ? compare(s, l, now) : afterProcessGone({ ...s, alive: false, pollMismatch: 0 }, now))
  })
  for (const l of byId.values()) {
    if (l.status === 'unknown') continue
    const turn = l.status === 'busy' ? 'working' : l.status === 'waiting' ? 'needs_permission' : 'done_unseen'
    result.push({ ...newSession(l.sessionId, l.cwd, now), title: l.name, startedAt: l.startedAt, turn, handledAt: null })
  }
  return result
}

export function markSeen(s: Session, now: number): Session {
  if (!isWaiting(s.turn)) return s
  return { ...turnTo(s, 'seen', now), waitingTool: null, heldQuestion: null, pollMismatch: 0 }
}

function newSession(sessionId: string, cwd: string, at: number): Session {
  return {
    sessionId, cwd, title: null, kind: 'unknown', turn: 'seen', alive: true, since: at, startedAt: at,
    lastEventAt: 0, handledAt: at, excerpt: null, waitingTool: null, pollMismatch: 0,
    hostSessionId: null, heldQuestion: null, awaitingSubagents: false,
  }
}

function turnTo(s: Session, turn: Turn, at: number): Session {
  if (s.turn === turn) return s
  const handledAt = isWaiting(turn) ? null : isWaiting(s.turn) ? at : s.handledAt
  return { ...s, turn, since: at, handledAt }
}

function toWorking(s: Session, at: number): Session {
  return { ...turnTo(s, 'working', at), excerpt: null, waitingTool: null, awaitingSubagents: false }
}

function holdQuestion(s: Session): Session {
  const isTextQuestion = s.turn === 'asking' && s.waitingTool === null
  return isTextQuestion ? { ...s, heldQuestion: s.excerpt } : s
}

function afterAnswer(s: Session, e: SessionEvent): Session {
  const message = e.lastMessage ?? ''
  const settled = { ...s, waitingTool: null, awaitingSubagents: false }
  if (classifyMessage(message) === 'asking') {
    return { ...turnTo(settled, 'asking', e.at), excerpt: excerpt(message), heldQuestion: null }
  }
  if (s.heldQuestion !== null) return { ...turnTo(settled, 'asking', e.at), excerpt: s.heldQuestion }
  if (e.subagentsRunning) return { ...toWorking(s, e.at), awaitingSubagents: true }
  return { ...turnTo(settled, 'done_unseen', e.at), excerpt: excerpt(message) }
}

/** An open permission or question prompt is lost with the process, so that work was cut off too. */
function afterProcessGone(s: Session, at: number): Session {
  if (s.turn !== 'working' && !isPrompting(s)) return s
  return { ...turnTo(s, 'interrupted', at), waitingTool: null, awaitingSubagents: false }
}

/** An open prompt, as opposed to a question left in the last message. */
function isPrompting(s: Session): boolean {
  return s.turn === 'needs_permission' || (s.turn === 'asking' && s.waitingTool !== null)
}

function compare(s: Session, l: LiveSession, now: number): Session {
  const seen = { ...s, alive: true, title: l.name ?? s.title }
  const turn = turnFromPoll(s, l.status)
  if (turn === null) return { ...seen, pollMismatch: 0 }
  if (s.pollMismatch + 1 < POLLS_TO_BELIEVE) return { ...seen, pollMismatch: s.pollMismatch + 1 }
  const next = turn === 'working' ? toWorking(holdQuestion(seen), now) : { ...turnTo(seen, turn, now), waitingTool: null }
  return { ...next, pollMismatch: 0 }
}

/** The turn a poll suggests, or null when it agrees with what we have. */
function turnFromPoll(s: Session, status: LiveSession['status']): Turn | null {
  switch (status) {
    case 'unknown':
      return null
    case 'busy':
      return s.turn === 'working' ? null : 'working'
    case 'waiting':
      return isPrompting(s) || s.turn === 'seen' ? null : 'needs_permission'
    case 'idle':
      if (!isPrompting(s) && (s.turn !== 'working' || s.awaitingSubagents)) return null
      // Without hooks we cannot tell Esc from a finished answer, so keep it on the board.
      return s.lastEventAt === 0 ? 'done_unseen' : 'seen'
  }
}

function unlessSame(before: Session, after: Session): Session {
  return (Object.keys(after) as (keyof Session)[]).every((k) => before[k] === after[k]) ? before : after
}
