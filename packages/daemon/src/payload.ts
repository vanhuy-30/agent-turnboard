import type { SessionEvent, SessionKind } from '@turnboard/core'

const TYPES: Record<string, SessionEvent['type']> = {
  SessionStart: 'started',
  UserPromptSubmit: 'prompt',
  PermissionRequest: 'permission_wait',
  PreToolUse: 'tool_start',
  PostToolUse: 'tool_end',
  PostToolUseFailure: 'tool_end',
  Stop: 'stopped',
  StopFailure: 'failed',
  SessionEnd: 'ended',
}
const KINDS: Record<string, SessionKind> = { '1': 'interactive', '0': 'headless' }

/** Reads an event written by plugin/hooks/record.sh. Null when it is not one we use. */
export function parsePayload(raw: unknown, at: number): SessionEvent | null {
  if (typeof raw !== 'object' || raw === null) return null
  const p = raw as Record<string, unknown>
  const sessionId = text(p.session_id)
  const cwd = text(p.cwd)
  const type = eventType(p)
  if (!sessionId || !cwd || !type) return null

  const event: SessionEvent = { sessionId, cwd, at, type, kind: KINDS[text(p.attended)] ?? 'unknown' }
  if (text(p.tool_name)) event.tool = text(p.tool_name)
  if (text(p.host_session_id)) event.hostSessionId = text(p.host_session_id)
  if (text(p.agent_id)) event.agentId = text(p.agent_id)
  if (type === 'stopped') {
    event.lastMessage = reopenCutCodeBlock(text(p.last_assistant_message))
    event.subagentsRunning = Array.isArray(p.background_types) && p.background_types.includes('subagent')
  }
  return event
}

function eventType(p: Record<string, unknown>): SessionEvent['type'] | undefined {
  const name = text(p.hook_event_name)
  if (name === 'UserPromptSubmit' && p.auto_prompt === true) return 'auto_prompt'
  if (name === 'Interrupt') return p.source === 'user' ? 'user_interrupt' : 'failed'
  // Its permission request opens the same prompt.
  if (p.tool_name === 'AskUserQuestion' && (name === 'PreToolUse' || name === 'PermissionRequest')) return 'question_wait'
  return Object.hasOwn(TYPES, name) ? TYPES[name] : undefined
}

/** The hook keeps only the end of a message, which can leave a closing fence that looks like an opening one. */
function reopenCutCodeBlock(message: string): string {
  const fences = message.match(/^\s*(```|~~~)/gm)?.length ?? 0
  return [...message].length >= 500 && fences % 2 === 1 ? '```\n' + message : message
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}
