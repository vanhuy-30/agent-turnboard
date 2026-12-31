import { mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, expect, test } from 'vitest'
import { createClaude, OpenUnsupported } from '../src/claude'

const FAKE = join(import.meta.dirname, 'fixtures/fake-claude.mjs')
const ID = '11111111-2222-4333-8444-555555555555'
const HOST = `local_${ID}`
let dir: string
// The fake stands in for /usr/bin/open too: it only notes how it was called.
const claude = createClaude(FAKE, { opener: FAKE, timeoutMs: 1000 })
const answer = (text: string) => writeFileSync(join(dir, 'agents.txt'), text)
const calls = () => readFileSync(join(dir, 'calls.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))

beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'turnboard-')))
  process.env.FAKE_CLAUDE_DIR = dir
  answer('[]')
})

test('lists sessions', async () => {
  const row = { pid: 1, cwd: '/code/shop-app', kind: 'interactive', startedAt: 5, sessionId: ID, name: 'Fix login', status: 'waiting' }
  answer(JSON.stringify([row, { ...row, sessionId: 'b', name: undefined, status: 'napping' }, { pid: 3 }]))
  expect(await claude.listSessions()).toEqual([
    { sessionId: ID, cwd: '/code/shop-app', name: 'Fix login', status: 'waiting', startedAt: 5 },
    { sessionId: 'b', cwd: '/code/shop-app', name: null, status: 'unknown', startedAt: 5 },
  ])
  expect(calls()[0].args).toEqual(['agents', '--json'])
})

test.each(['FAIL', 'HANG', '[{"sess', '{"error":"x"}'])('a listing that answers %s is an error, not an empty list', async (text) => {
  answer(text)
  await expect(claude.listSessions()).rejects.toThrow()
})

test('reads the version', async () => {
  expect(await claude.version()).toBe('2.1.358 (Claude Code)')
})

test('opens a Desktop session by its link', async () => {
  await claude.open({ sessionId: ID, hostSessionId: HOST, cwd: '/nowhere' })
  expect(calls().map((c) => c.args)).toEqual([[`claude://claude.ai/epitaxy/${HOST}`]])
})

test('opens any other session through the CLI, in its folder', async () => {
  await claude.open({ sessionId: ID, hostSessionId: null, cwd: dir })
  expect(calls()).toEqual([{ args: ['--desktop', '--resume', ID], cwd: dir }])
})

test('says so when opening fails', async () => {
  answer('FAIL')
  await expect(claude.open({ sessionId: ID, hostSessionId: HOST, cwd: dir })).rejects.toThrow(OpenUnsupported)
  await expect(claude.open({ sessionId: ID, hostSessionId: null, cwd: '/nowhere' })).rejects.toThrow(OpenUnsupported)
})

test.each([
  ['--help', null], [`${ID} --x`, null], [ID, 'local_../../settings'], [ID, `${HOST}?a=b`],
])('refuses the ids %j, %j', async (sessionId, hostSessionId) => {
  await expect(claude.open({ sessionId, hostSessionId, cwd: dir })).rejects.toThrow('Invalid session id')
  expect(() => calls()).toThrow()
})

test('installs the plugin from a folder and removes it again', async () => {
  await claude.installPlugin('/app/market')
  await claude.removePlugin()
  expect(calls().map((c) => c.args.join(' '))).toEqual([
    'plugin marketplace add /app/market',
    'plugin install turnboard@turnboard',
    'plugin uninstall turnboard@turnboard',
    'plugin marketplace remove turnboard',
  ])
  answer('FAIL')
  await expect(claude.installPlugin('/app/market')).rejects.toThrow()
})

test.each([
  [[{ id: 'turnboard@turnboard', enabled: true }], true],
  [[{ id: 'turnboard@turnboard', enabled: false }], false],
  [[{ id: 'other@turnboard', enabled: true }], false],
])('knows whether the plugin is on: %j', async (list, on) => {
  answer(JSON.stringify(list))
  expect(await claude.hasPlugin()).toBe(on)
})
