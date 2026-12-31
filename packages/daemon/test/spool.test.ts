import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { SessionEvent } from '@turnboard/core'
import { afterEach, expect, test, vi } from 'vitest'
import { drainSpool, watchSpool } from '../src/spool'

const newDir = () => mkdtempSync(join(tmpdir(), 'turnboard-'))
function put(dir: string, name: string, seconds: number, content: unknown = { session_id: name, cwd: '/', hook_event_name: 'Stop' }) {
  // Appears whole, as with the hook's `mv`.
  const draft = join(dir, `draft-${name}`.replace('.json', ''))
  writeFileSync(draft, typeof content === 'string' ? content : JSON.stringify(content))
  utimesSync(draft, seconds, seconds)
  renameSync(draft, join(dir, name))
}
const collect = () => {
  const events: SessionEvent[] = []
  return { events, add: (e: SessionEvent) => void events.push(e) }
}

let watcher: { stop(): void } | undefined
afterEach(() => watcher?.stop())

test('reads events oldest first and removes them', async () => {
  const dir = newDir()
  put(dir, 'a.json', 300)
  put(dir, 'b.json', 100)
  put(dir, 'c.json', 200)
  const { events, add } = collect()
  expect(await drainSpool(dir, add)).toBe(3)
  expect(events.map((e) => [e.sessionId, e.at])).toEqual([['b.json', 100_000], ['c.json', 200_000], ['a.json', 300_000]])
  expect(readdirSync(dir)).toEqual([])
})

test('sets broken files aside and goes on', async () => {
  const dir = newDir()
  put(dir, 'a.json', 1, '{"session_id":')
  put(dir, 'b.json', 2, { hello: 1 })
  put(dir, 'c.json', 3)
  const { events, add } = collect()
  expect(await drainSpool(dir, add)).toBe(1)
  expect(events).toHaveLength(1)
  expect(readdirSync(join(dir, 'bad')).sort()).toEqual(['a.json', 'b.json'])
})

test('a file it may not read does not hold up the others', async () => {
  const dir = newDir()
  put(dir, 'a.json', 1)
  chmodSync(join(dir, 'a.json'), 0o000)
  put(dir, 'b.json', 2)
  const { events, add } = collect()
  expect(await drainSpool(dir, add)).toBe(1)
  expect(events.map((e) => e.sessionId)).toEqual(['b.json'])
  expect(readdirSync(dir)).toEqual(['bad'])
})

test('a failure that goes on is reported once', async () => {
  const dir = newDir()
  const errors: unknown[] = []
  watcher = watchSpool(dir, () => { throw new Error('disk full') }, (error) => errors.push(error))
  put(dir, 'a.json', 1)
  await new Promise((r) => setTimeout(r, 2500))
  expect(errors).toHaveLength(1)
})

test('keeps at most 100 broken files, the newest', async () => {
  const dir = newDir()
  for (let i = 0; i < 105; i++) put(dir, `${i}.json`, i + 1, 'x')
  await drainSpool(dir, () => {})
  const kept = readdirSync(join(dir, 'bad'))
  expect(kept).toHaveLength(100)
  expect(kept).not.toContain('4.json')
  expect(kept).toContain('104.json')
})

test('an event that could not be handled is read again', async () => {
  const dir = newDir()
  put(dir, 'a.json', 1)
  await expect(drainSpool(dir, () => { throw new Error('disk full') })).rejects.toThrow('disk full')
  expect(await drainSpool(dir, () => {})).toBe(1)
})

test('leaves files being written alone and clears abandoned ones', async () => {
  const dir = newDir()
  put(dir, '.tmp.old', 1)
  put(dir, '.tmp.new', Date.now() / 1000)
  expect(await drainSpool(dir, () => {})).toBe(0)
  expect(readdirSync(dir)).toEqual(['.tmp.new'])
})

test('a missing folder holds no events', async () => {
  expect(await drainSpool('/nowhere/spool', () => {})).toBe(0)
})

test('watching creates the folder and picks up new events', async () => {
  const dir = join(newDir(), 'spool')
  const { events, add } = collect()
  watcher = watchSpool(dir, add)
  expect(existsSync(dir)).toBe(true)
  put(dir, 'a.json', 1)
  await vi.waitFor(() => expect(events).toHaveLength(1), 2000)
  put(dir, 'b.json', 2)
  await vi.waitFor(() => expect(events).toHaveLength(2), 2000)
})

test('watching goes on after a failure', async () => {
  const dir = newDir()
  mkdirSync(dir, { recursive: true })
  const { events, add } = collect()
  const errors: unknown[] = []
  let fail = true
  watcher = watchSpool(dir, (e) => { if (fail) throw new Error('disk full'); add(e) }, (error) => errors.push(error))
  put(dir, 'a.json', 1)
  await vi.waitFor(() => expect(errors.length).toBeGreaterThan(0), 2000)
  fail = false
  put(dir, 'b.json', 2)
  await vi.waitFor(() => expect(events).toHaveLength(2), 2000)
})

test('stopping halfway leaves the remaining events for next time', async () => {
  const dir = newDir()
  put(dir, 'a.json', 1)
  put(dir, 'b.json', 2)
  const { events, add } = collect()
  watcher = watchSpool(dir, (e) => { add(e); watcher!.stop() })
  await vi.waitFor(() => expect(events).toHaveLength(1), 2000)
  await new Promise((r) => setTimeout(r, 100))
  expect(readdirSync(dir)).toContain('b.json')
  expect(events).toHaveLength(1)
})
