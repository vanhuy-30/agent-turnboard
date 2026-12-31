import { mkdtempSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Session } from '@turnboard/core'
import { expect, test } from 'vitest'
import { openStore } from '../src/store'

const DAY = 86_400_000
const session = (id: string, over: Partial<Session> = {}): Session => ({
  sessionId: id, cwd: '/code/shop-app', title: 'Sửa "nút" 👍', kind: 'interactive', turn: 'asking', alive: true, since: 1.5,
  startedAt: 1, lastEventAt: 2, handledAt: null, excerpt: "it's?", waitingTool: null, waitingAgent: null, pollMismatch: 1,
  hostSessionId: 'local_1', heldQuestion: null, awaitingSubagents: false, ...over,
})
const dbFile = () => join(mkdtempSync(join(tmpdir(), 'turnboard-')), 'turnboard.db')

test('sessions survive closing and reopening', () => {
  const file = dbFile()
  const first = openStore(file)
  first.save(session('a', { turn: 'working' }))
  first.save(session('a'))
  first.save(session('b'))
  first.close()

  const store = openStore(file)
  expect(store.get('a')).toEqual(session('a'))
  expect(store.get('missing')).toBeNull()
  expect(store.all().map((s) => s.sessionId).sort()).toEqual(['a', 'b'])
  store.close()
})

test('only this user can read the database', () => {
  const file = dbFile()
  const store = openStore(file)
  store.save(session('a'))
  for (const f of [file, `${file}-wal`]) expect(statSync(f).mode & 0o777).toBe(0o600)
  store.close()
})

test('purge drops sessions handled more than 30 days ago, never waiting ones', () => {
  const store = openStore(':memory:')
  const now = 100 * DAY
  store.save(session('edge', { turn: 'seen', handledAt: now - 30 * DAY }))
  store.save(session('gone', { turn: 'seen', handledAt: now - 30 * DAY - 1 }))
  store.save(session('waiting', { since: now - 60 * DAY }))
  store.save(session('running', { turn: 'working', handledAt: now - 40 * DAY }))
  store.save(session('script', { kind: 'headless', turn: 'done_unseen', alive: false, lastEventAt: now - DAY - 1 }))
  store.save(session('running', { kind: 'headless', turn: 'working', lastEventAt: now - 2 * DAY }))
  store.purge(now)
  expect(store.all().map((s) => s.sessionId).sort()).toEqual(['edge', 'running', 'waiting'])
  expect(store.get('waiting')!.excerpt).toBe("it's?")
})
