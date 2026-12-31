import { describe, expect, test } from 'vitest'
import { applyEvent, isWaiting, markSeen, reconcile } from '../src/session'
import type { LiveSession, Session, SessionEvent, Turn } from '../src/types'

type Step = Partial<SessionEvent> & Pick<SessionEvent, 'type'>

/** Applies events one second apart, starting at 1000. */
function run(...steps: Step[]): Session {
  return steps.reduce<Session | null>(
    (s, step, i) =>
      applyEvent(s, { sessionId: 's1', cwd: '/code/shop-app', kind: 'interactive', at: 1000 * (i + 1), ...step }),
    null,
  )!
}
const live = (status: LiveSession['status'], over: Partial<LiveSession> = {}): LiveSession => ({
  sessionId: 's1', cwd: '/code/shop-app', name: 'Fix login', status, startedAt: 500, ...over,
})
function poll(s: Session, times: number, ...list: LiveSession[]): Session {
  for (let i = 0; i < times; i++) s = reconcile([s], list, 100_000 + i * 15_000)[0]!
  return s
}

const prompt: Step = { type: 'prompt' }
const bashWait: Step = { type: 'permission_wait', tool: 'Bash' }
const questionWait: Step = { type: 'question_wait', tool: 'AskUserQuestion' }
const asks: Step = { type: 'stopped', lastMessage: 'Keep the old button?' }
const done: Step = { type: 'stopped', lastMessage: 'Fixed.' }

describe('events', () => {
  test('a new session with no prompt yet is nobody waiting', () => {
    expect(run({ type: 'started' })).toMatchObject({ turn: 'seen', alive: true, startedAt: 1000 })
  })

  test('a prompt starts work and clears the old excerpt', () => {
    expect(run(asks, prompt)).toMatchObject({ turn: 'working', excerpt: null })
  })

  test('a permission request names the tool', () => {
    expect(run(prompt, bashWait)).toMatchObject({ turn: 'needs_permission', waitingTool: 'Bash' })
  })

  test.each<[string, Step[], Turn]>([
    ['another tool ends', [{ type: 'tool_end', tool: 'Read' }], 'needs_permission'],
    ['the approved tool ends', [{ type: 'tool_end', tool: 'Bash' }], 'working'],
    ['a parallel tool starts', [{ type: 'tool_start', tool: 'Read' }], 'needs_permission'],
    ['a subagent starts a tool', [{ type: 'tool_start', tool: 'Read', agentId: 'a1' }], 'needs_permission'],
    ['Bash of a subagent ends', [{ type: 'tool_end', tool: 'Bash', agentId: 'a1' }], 'needs_permission'],
    ['Claude answers', [done], 'done_unseen'],
  ])('while Bash waits for permission, %s', (_name, steps, turn) => {
    expect(run(prompt, bashWait, ...steps).turn).toBe(turn)
  })

  test('the prompt of a subagent goes only when that subagent goes on', () => {
    const wait: Step = { ...bashWait, agentId: 'a1' }
    for (const agentId of ['a2', undefined]) expect(run(prompt, wait, { type: 'tool_end', tool: 'Bash', agentId }).turn).toBe('needs_permission')
    expect(run(prompt, wait, { type: 'tool_end', tool: 'Bash', agentId: 'a1' }).turn).toBe('working')
  })

  test('an API error stops the work and stays on the board', () => {
    const s = run(prompt, { type: 'failed', lastMessage: 'API Error: Rate limit reached' })
    expect(s).toMatchObject({ turn: 'interrupted', waitingTool: null })
    expect(poll(s, 3, live('idle')).turn).toBe('interrupted')
    expect(run(prompt, { type: 'failed', agentId: 'a1' }).turn).toBe('working')
  })

  test('Esc by the user is nobody waiting, a stop by something else is an interruption', () => {
    expect(run(prompt, { type: 'user_interrupt' })).toMatchObject({ turn: 'seen', handledAt: 2000 })
    expect(run(prompt, bashWait, { type: 'user_interrupt' })).toMatchObject({ turn: 'seen', waitingTool: null })
    expect(run(prompt, { type: 'failed' }).turn).toBe('interrupted')
  })

  test('a question prompt asks until it is answered', () => {
    expect(run(prompt, questionWait)).toMatchObject({ turn: 'asking', waitingTool: 'AskUserQuestion' })
    expect(run(prompt, questionWait, { type: 'tool_end', tool: 'AskUserQuestion' })).toMatchObject({ turn: 'working', waitingTool: null })
  })

  test('the last message decides between asking and done', () => {
    expect(run(prompt, asks)).toMatchObject({ turn: 'asking', excerpt: 'Keep the old button?', waitingTool: null })
    expect(run(prompt, done)).toMatchObject({ turn: 'done_unseen', excerpt: 'Fixed.' })
  })

  test.each<[string, Step[], Turn]>([
    ['a text question', [asks], 'asking'],
    ['a finished answer', [done], 'done_unseen'],
    ['running work', [prompt], 'interrupted'],
    ['a permission prompt', [prompt, bashWait], 'interrupted'],
    ['a question prompt', [prompt, questionWait], 'interrupted'],
  ])('when the process ends during %s', (_name, steps, turn) => {
    expect(run(...steps, { type: 'ended' })).toMatchObject({ turn, alive: false, waitingTool: null })
  })

  test('reopening Desktop keeps a waiting session as it was', () => {
    const before = run(prompt, asks)
    const after = run(prompt, asks, { type: 'ended' }, { type: 'started' })
    expect(after).toMatchObject({ turn: 'asking', since: before.since, excerpt: before.excerpt, alive: true })
    expect(run(prompt, { type: 'ended' }, { type: 'started' })).toMatchObject({ turn: 'interrupted', since: 2000 })
  })

  test('an event older than the last one changes nothing', () => {
    const s = run(prompt, asks)
    expect(applyEvent(s, { sessionId: 's1', cwd: '/x', kind: 'interactive', type: 'prompt', at: 1500 })).toEqual(s)
  })

  test.each<[string, Step[]]>([
    ['a question', [prompt, asks]],
    ['a report after a held question', [asks, { type: 'auto_prompt' }, done]],
    ['a permission request', [prompt, bashWait]],
    ['an end', [prompt, { type: 'ended' }]],
  ])('receiving %s twice is the same as once', (_name, steps) => {
    const last = { ...steps.at(-1)!, at: steps.length * 1000 }
    expect(run(...steps, last)).toEqual(run(...steps))
  })

  test('since moves only when the turn changes', () => {
    expect(run(prompt, { type: 'tool_start', tool: 'Read' }, { type: 'tool_end', tool: 'Read' }).since).toBe(1000)
    expect(run(prompt, { type: 'tool_start', tool: 'Read' }, done).since).toBe(3000)
  })

  test('answering marks the wait as handled, waiting again clears that', () => {
    expect(run(prompt, asks, prompt).handledAt).toBe(3000)
    expect(run(prompt, asks, prompt, done).handledAt).toBeNull()
  })

  test('the Desktop id and the kind survive events that lack them', () => {
    const s = run({ type: 'started', hostSessionId: 'local_1' }, { type: 'prompt', kind: 'unknown' })
    expect(s).toMatchObject({ hostSessionId: 'local_1', kind: 'interactive' })
  })
})

describe('background subagents', () => {
  const doneButRunning: Step = { ...done, subagentsRunning: true }

  test('a plain answer with subagents running is still work', () => {
    const s = run(prompt, doneButRunning)
    expect(s).toMatchObject({ turn: 'working', awaitingSubagents: true })
    expect(poll(s, 3, live('idle')).turn).toBe('working')
  })

  test('a question stays asked while subagents work and report back', () => {
    const working: Step = { type: 'tool_start', tool: 'Bash', agentId: 'a1' }
    expect(run(prompt, { ...asks, subagentsRunning: true }, working).turn).toBe('asking')
    expect(run(prompt, asks, { type: 'auto_prompt' }, done)).toMatchObject({ turn: 'asking', excerpt: 'Keep the old button?' })
    expect(run(prompt, asks, { ...bashWait, agentId: 'a1' }, { type: 'tool_end', tool: 'Bash', agentId: 'a1' }, done).turn).toBe('asking')
  })

  test('the user answering drops the held question', () => {
    expect(run(asks, prompt, done).turn).toBe('done_unseen')
    expect(run(asks, { type: 'auto_prompt' }, prompt, done).turn).toBe('done_unseen')
  })
})

describe('markSeen', () => {
  test.each<[string, Step[]]>([
    ['a permission prompt', [prompt, bashWait]],
    ['a question', [asks]],
    ['an interruption', [prompt, { type: 'ended' }]],
    ['a finished answer', [done]],
  ])('clears %s', (_name, steps) => {
    const s = markSeen(run(...steps), 9000)
    expect(s).toMatchObject({ turn: 'seen', handledAt: 9000 })
    expect(poll(s, 3, live('waiting')).turn).toBe('seen')
  })

  test('leaves running work alone', () => {
    const s = run(prompt)
    expect(markSeen(s, 9000)).toEqual(s)
  })

  test('a question marked seen does not come back with a subagent report', () => {
    const s = markSeen(run(asks, { type: 'auto_prompt' }, done), 9000)
    expect(applyEvent(s, { sessionId: 's1', cwd: '/', kind: 'interactive', type: 'stopped', lastMessage: 'Fixed.', at: 10_000 }).turn).toBe('done_unseen')
  })
})

describe('reconcile', () => {
  test.each<[string, Step[], Turn]>([
    ['running work', [prompt], 'interrupted'],
    ['a permission prompt', [prompt, bashWait], 'interrupted'],
    ['a text question', [asks], 'asking'],
    ['a finished answer', [done], 'done_unseen'],
  ])('%s without a process', (_name, steps, turn) => {
    expect(poll(run(...steps), 1)).toMatchObject({ turn, alive: false })
  })

  test.each<[string, Step[], LiveSession['status'], Turn, Turn]>([
    ['work that stopped without a word', [prompt], 'idle', 'working', 'done_unseen'],
    ['a permission prompt that went away', [prompt, bashWait], 'idle', 'needs_permission', 'done_unseen'],
    ['a question prompt that went away', [prompt, questionWait], 'idle', 'asking', 'done_unseen'],
    ['a text question', [asks], 'idle', 'asking', 'asking'],
    ['an interruption', [prompt, { type: 'ended' }], 'idle', 'interrupted', 'interrupted'],
    ['a missed answer', [prompt, bashWait], 'busy', 'needs_permission', 'working'],
    ['a missed prompt', [prompt], 'waiting', 'working', 'needs_permission'],
  ])('%s: needs two polls to change', (_name, steps, status, once, twice) => {
    const s = run(...steps)
    expect(poll(s, 1, live(status)).turn).toBe(once)
    expect(poll(s, 2, live(status)).turn).toBe(twice)
  })

  test('disagreeing polls must be consecutive', () => {
    let s = poll(run(prompt), 1, live('idle'))
    s = poll(s, 1, live('busy'))
    expect(poll(s, 1, live('idle')).turn).toBe('working')
    s = poll(run(prompt), 1, live('idle'))
    s = applyEvent(s, { sessionId: 's1', cwd: '/', kind: 'interactive', type: 'tool_start', at: 200_000 })
    expect(reconcile([s], [live('idle')], 210_000)[0]!.turn).toBe('working')
  })

  test.each<[string, Step[], LiveSession['status'], Step, Turn]>([
    ['a prompt nobody reported, beside a busy subagent', [prompt], 'waiting', { type: 'tool_end', tool: 'Read', agentId: 'a1' }, 'needs_permission'],
    ['a denied permission Claude works around', [prompt, bashWait], 'busy', { type: 'tool_start', tool: 'Read' }, 'working'],
  ])('polls get through between tool events: %s', (_name, steps, status, step, turn) => {
    let s = run(...steps)
    for (let i = 1; i <= 6; i++) {
      s = reconcile([s], [live(status)], i * 100_000)[0]!
      s = applyEvent(s, { sessionId: 's1', cwd: '/', kind: 'interactive', at: i * 100_000 + 1, ...step })
    }
    expect(s.turn).toBe(turn)
  })

  test('a prompt only the polls know stays until they say otherwise', () => {
    const s = poll(run(prompt), 2, live('waiting'))
    const after = applyEvent(s, { sessionId: 's1', cwd: '/', kind: 'interactive', type: 'tool_end', tool: 'Read', at: 200_000 })
    expect(after).toMatchObject({ turn: 'needs_permission', waitingTool: null })
    expect(reconcile(reconcile([after], [live('busy')], 210_000), [live('busy')], 225_000)[0]!.turn).toBe('working')
  })

  test('a poll that began before the last event says nothing', () => {
    const s = run(prompt)
    expect(reconcile([s], [], 900)).toEqual([s])
  })

  test.each<[LiveSession['status'], Turn]>([
    ['busy', 'working'], ['waiting', 'needs_permission'], ['idle', 'done_unseen'],
  ])('finds an unknown %s session', (status, turn) => {
    expect(reconcile([], [live(status)], 7000)).toEqual([
      expect.objectContaining({ turn, since: 7000, startedAt: 500, title: 'Fix login', kind: 'unknown', alive: true, lastEventAt: 0 }),
    ])
  })

  test('a session no hook has reported ends as done, not as seen', () => {
    const [s] = reconcile([], [live('busy')], 7000)
    expect(poll(s!, 2, live('idle')).turn).toBe('done_unseen')
  })

  test('a status it does not know changes nothing', () => {
    expect(poll(run(prompt), 3, live('unknown'))).toMatchObject({ turn: 'working', alive: true })
    expect(reconcile([], [live('unknown')], 7000)).toEqual([])
  })

  test('keeps the last known title', () => {
    const named = poll(run(asks), 1, live('idle'))
    expect(named.title).toBe('Fix login')
    expect(poll(named, 1, live('idle', { name: null })).title).toBe('Fix login')
    expect(poll(named, 1).title).toBe('Fix login')
  })

  test('returns the same object when nothing changed', () => {
    const s = poll(run(asks), 1, live('idle'))
    expect(reconcile([s], [live('idle')], 200_000)[0]).toBe(s)
  })
})

test('waiting turns', () => {
  const turns: Turn[] = ['working', 'needs_permission', 'asking', 'interrupted', 'done_unseen', 'seen']
  expect(turns.filter(isWaiting)).toEqual(['needs_permission', 'asking', 'interrupted', 'done_unseen'])
})
