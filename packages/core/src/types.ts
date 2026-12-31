export type Turn = 'working' | 'needs_permission' | 'asking' | 'interrupted' | 'done_unseen' | 'seen'
export type SessionKind = 'interactive' | 'scheduled' | 'subagent' | 'headless' | 'unknown'

export type SessionEvent = {
  sessionId: string
  at: number
  cwd: string
  kind: SessionKind
  type:
    | 'started'
    | 'prompt'
    /** A background subagent reported back; the user typed nothing. */
    | 'auto_prompt'
    | 'permission_wait'
    | 'question_wait'
    | 'tool_start'
    | 'tool_end'
    | 'stopped'
    | 'ended'
  tool?: string
  lastMessage?: string
  /** Claude Desktop's own id for the session, needed to open it. */
  hostSessionId?: string
  fromSubagent?: boolean
  subagentsRunning?: boolean
}

export type Session = {
  sessionId: string
  cwd: string
  title: string | null
  kind: SessionKind
  turn: Turn
  /** Desktop closes idle processes, so this says nothing about whose turn it is. */
  alive: boolean
  since: number
  startedAt: number
  /** 0 when only `claude agents` has shown the session, never a hook. */
  lastEventAt: number
  handledAt: number | null
  excerpt: string | null
  /** Tool behind an open permission or question prompt. Null for a question asked in plain text. */
  waitingTool: string | null
  /** Consecutive polls that disagree with `turn`. */
  pollMismatch: number
  hostSessionId: string | null
  /** Unanswered text question, kept while a subagent makes the session run again. */
  heldQuestion: string | null
  awaitingSubagents: boolean
}

export type LiveSession = {
  sessionId: string
  cwd: string
  name: string | null
  /** `unknown` is a status this version of Turnboard does not know. */
  status: 'busy' | 'waiting' | 'idle' | 'unknown'
  startedAt: number
}
