import { chmodSync, mkdirSync, mkdtempSync, renameSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Board, LiveSession } from '@turnboard/core'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Claude } from '../src/claude'
import { createEngine, type Engine } from '../src/engine'
import { openStore } from '../src/store'

const DAY = 86_400_000
let home: string
let clock: number
let engine: Engine | undefined
let listing: () => Promise<LiveSession[]>
let lists: number
let opened: unknown[]

const claude: Pick<Claude, 'listSessions' | 'open'> = {
  listSessions: () => { lists++; return listing() },
  open: async (s) => void opened.push(s),
}
const live = (status: LiveSession['status'], sessionId = 's1'): LiveSession =>
  ({ sessionId, cwd: '/code/shop-app', name: 'Fix login', status, startedAt: 1 })

function put(event: string, at: number, over: object = {}) {
  // Appears whole, as with the hook's `mv`.
  const file = join(home, 'spool', `${event}-${at}`)
  writeFileSync(file, JSON.stringify({ session_id: 's1', cwd: '/code/shop-app', hook_event_name: event, attended: '1', ...over }))
  utimesSync(file, at / 1000, at / 1000)
  renameSync(file, `${file}.json`)
}
const asks = { last_assistant_message: 'Keep it?' }
const settle = () => new Promise((r) => setTimeout(r, 60))
async function nextPoll() {
  clock += 15_000
  vi.advanceTimersByTime(15_000)
  await settle()
}
async function open(): Promise<Engine> {
  engine = createEngine({ store: openStore(join(home, 'turnboard.db')), claude, spoolDir: join(home, 'spool'), now: () => clock })
  await engine.start()
  return engine
}
const turns = (b: Board) => [...b.waiting, ...b.old, ...b.working].map((r) => r.turn)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  home = mkdtempSync(join(tmpdir(), 'turnboard-'))
  mkdirSync(join(home, 'spool'))
  clock = 1_000_000
  lists = 0
  opened = []
  listing = async () => []
})
afterEach(async () => {
  await engine?.stop()
  engine = undefined
  vi.useRealTimers()
  vi.restoreAllMocks()
})

test('reads missed events before it looks at live sessions', async () => {
  put('UserPromptSubmit', 1000)
  put('Stop', 2000, asks)
  listing = async () => [live('idle')]
  expect((await open()).board().waiting).toMatchObject([{ turn: 'asking', since: 2000, title: 'Fix login', excerpt: 'Keep it?' }])
})

test('starts even when the events cannot be read', async () => {
  chmodSync(join(home, 'spool'), 0o000)
  expect(turns((await open()).board())).toEqual([])
  chmodSync(join(home, 'spool'), 0o700)
  put('Stop', 2000, asks)
  await vi.waitFor(() => { vi.advanceTimersByTime(1000); expect(turns(engine!.board())).toEqual(['asking']) }, 2000)
})

test('keeps no words of a session that a script runs', async () => {
  put('Stop', 2000, { ...asks, attended: '0' })
  await (await open()).stop()
  const s = openStore(join(home, 'turnboard.db'))
  expect(s.get('s1')).toMatchObject({ kind: 'headless', excerpt: null, heldQuestion: null })
  s.close()
})

test('a waiting session is still there after a restart', async () => {
  put('Stop', 2000, asks)
  await (await open()).stop()
  expect(turns((await open()).board())).toEqual(['asking'])
})

test('a failing listing changes nothing', async () => {
  put('UserPromptSubmit', 1000)
  listing = async () => { throw new Error('no claude') }
  const e = await open()
  await nextPoll()
  await nextPoll()
  expect(lists).toBe(3)
  expect(turns(e.board())).toEqual(['working'])
})

test('polls every 15 seconds, one at a time', async () => {
  const e = await open()
  let release = () => {}
  listing = () => new Promise((r) => { release = () => r([live('busy')]) })
  await nextPoll()
  await nextPoll()
  expect(lists).toBe(2)
  release()
  await settle()
  expect(turns(e.board())).toEqual(['working'])
  await nextPoll()
  expect(lists).toBe(3)
  release()
})

test('reports a change once, and only real changes', async () => {
  listing = async () => [live('idle')]
  const e = await open()
  const boards: Board[] = []
  const off = e.onChange((b) => boards.push(b))
  await nextPoll()
  expect(boards).toEqual([])

  put('UserPromptSubmit', clock)
  await vi.waitFor(() => expect(boards).toHaveLength(1), 2000)
  expect(turns(boards[0]!)).toEqual(['working'])
  put('PreToolUse', clock + 1, { tool_name: 'Read' })
  vi.advanceTimersByTime(1000)
  await settle()
  expect(boards).toHaveLength(1)

  off()
  put('Stop', clock + 2, asks)
  await vi.waitFor(() => expect(turns(e.board())).toEqual(['asking']), 2000)
  expect(boards).toHaveLength(1)
})

test('a finished answer moves to old without any event', async () => {
  put('Stop', 1_000_000, { last_assistant_message: 'Done.' })
  const e = await open()
  const boards: Board[] = []
  e.onChange((b) => boards.push(b))
  clock += 7 * DAY
  await nextPoll()
  expect(boards).toMatchObject([{ waiting: [], old: [{ turn: 'done_unseen' }] }])
})

test('marking as seen takes sessions off the board', async () => {
  put('Stop', 1000, asks)
  const e = await open()
  const boards: Board[] = []
  e.onChange((b) => boards.push(b))
  e.markSeen(['s1', 'unknown'])
  expect(turns(e.board())).toEqual([])
  expect(boards).toHaveLength(1)
})

test('forgets handled sessions after 30 days, at start and daily', async () => {
  const store = () => openStore(join(home, 'turnboard.db'))
  put('Stop', 1000, asks)
  const e = await open()
  e.markSeen(['s1'])
  clock += 31 * DAY
  vi.advanceTimersByTime(DAY)
  await settle()
  const s = store()
  expect(s.all()).toEqual([])
  s.close()
})

test('opens a session it knows', async () => {
  put('Stop', 1000, { ...asks, host_session_id: 'local_1' })
  const e = await open()
  await e.open('s1')
  expect(opened).toEqual([{ sessionId: 's1', hostSessionId: 'local_1', cwd: '/code/shop-app' }])
  await expect(e.open('nope')).rejects.toThrow('Unknown session')
})
