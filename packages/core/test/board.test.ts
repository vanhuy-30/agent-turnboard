import { expect, test } from 'vitest'
import { buildBoard } from '../src/board'
import type { Session, Turn } from '../src/types'

const DAY = 86_400_000
const NOW = 100 * DAY

function session(id: string, turn: Turn, since: number, over: Partial<Session> = {}): Session {
  return {
    sessionId: id, cwd: '/Users/me/code/shop-app', title: id, kind: 'interactive', turn, alive: true, since,
    startedAt: since, lastEventAt: since, handledAt: null, excerpt: null, waitingTool: null, waitingAgent: null, pollMismatch: 0,
    hostSessionId: null, heldQuestion: null, awaitingSubagents: false, ...over,
  }
}
const ids = (rows: { sessionId: string }[]) => rows.map((r) => r.sessionId)

test('urgent waits come first, then the longest wait', () => {
  const board = buildBoard([
    session('done-old', 'done_unseen', NOW - 900), session('ask-new', 'asking', NOW - 100),
    session('perm', 'needs_permission', NOW - 300), session('cut', 'interrupted', NOW - 500),
    session('done-new', 'done_unseen', NOW - 200),
  ], NOW)
  expect(ids(board.waiting)).toEqual(['cut', 'perm', 'ask-new', 'done-old', 'done-new'])
})

test('only finished answers get old, after 7 days', () => {
  const board = buildBoard([
    session('edge', 'done_unseen', NOW - 7 * DAY), session('older', 'done_unseen', NOW - 7 * DAY - 1),
    session('ask', 'asking', NOW - 8 * DAY),
  ], NOW)
  expect(ids(board.waiting)).toEqual(['ask', 'edge'])
  expect(ids(board.old)).toEqual(['older'])
})

test('seen sessions are nowhere, running ones have their own list', () => {
  const board = buildBoard([session('seen', 'seen', NOW), session('run', 'working', NOW)], NOW)
  expect(board).toMatchObject({ waiting: [], old: [], working: [{ sessionId: 'run' }] })
})

test('background sessions stay off the board', () => {
  const board = buildBoard([
    session('sub', 'asking', NOW, { kind: 'subagent' }), session('cli', 'done_unseen', NOW, { kind: 'headless' }),
    session('cron-done', 'done_unseen', NOW, { kind: 'scheduled' }), session('cron-run', 'working', NOW, { kind: 'scheduled' }),
    session('cron-ask', 'asking', NOW, { kind: 'scheduled' }), session('unknown', 'done_unseen', NOW, { kind: 'unknown' }),
  ], NOW)
  expect(ids(board.waiting)).toEqual(['cron-ask', 'unknown'])
  expect([...board.old, ...board.working]).toEqual([])
})

test.each([
  ['/Users/me/code/shop-app', 'shop-app'],
  ['/Users/me/code/shop-app/', 'shop-app'],
  ['/Users/me/code/shop-app/.claude/worktrees/calm-fox-12', 'shop-app'],
  ['/', '/'],
])('project of %s is %s', (cwd, project) => {
  expect(buildBoard([session('a', 'asking', NOW, { cwd })], NOW).waiting[0]!.project).toBe(project)
})

test('a session without a name shows its folder and start time', () => {
  const startedAt = new Date(2026, 0, 5, 9, 4).getTime()
  expect(buildBoard([session('a', 'asking', NOW, { title: null, startedAt })], NOW).waiting[0]!.title).toBe('shop-app 09:04')
})
