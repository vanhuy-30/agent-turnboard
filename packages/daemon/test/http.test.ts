import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { networkInterfaces, tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Board } from '@turnboard/core'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { OpenUnsupported } from '../src/claude'
import { UnknownSession, type Engine } from '../src/engine'
import { startServer } from '../src/http'

const TOKEN = 'a'.repeat(64)
const board = (id: string): Board => ({
  waiting: [{ sessionId: id, title: id, project: 'shop-app', cwd: '/', turn: 'asking', alive: true, since: 1, excerpt: null, waitingTool: null }],
  old: [], working: [],
})
let seen: string[][]
let listeners: Set<(b: Board) => void>
let server: Awaited<ReturnType<typeof startServer>>

const engine: Engine = {
  start: async () => {}, stop: async () => {},
  board: () => board('now'),
  markSeen: (ids) => void seen.push(ids),
  open: async (id) => {
    if (id === 'old-claude') throw new OpenUnsupported('no')
    if (id !== 'known') throw new UnknownSession()
  },
  onChange: (cb) => { listeners.add(cb); return () => void listeners.delete(cb) },
}

beforeEach(async () => {
  seen = []
  listeners = new Set()
  const root = mkdtempSync(join(tmpdir(), 'turnboard-'))
  const webRoot = join(root, 'web')
  mkdirSync(join(webRoot, 'assets'), { recursive: true })
  writeFileSync(join(root, 'secret.txt'), 'secret')
  writeFileSync(join(webRoot, 'index.html'), '<h1>board</h1>')
  writeFileSync(join(webRoot, 'assets/app.js'), 'run()')
  server = await startServer({ engine, token: TOKEN, port: 0, webRoot })
})
afterEach(() => server.close())

type Options = { method?: string; headers?: Record<string, string>; body?: string }
/** Unlike fetch, sends the path and headers exactly as given. */
function call(path: string, { method = 'GET', headers = {}, body }: Options = {}) {
  return new Promise<{ status: number; headers: Record<string, unknown>; body: string }>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: new URL(server.url).port, path, method, headers }, (res) => {
      let text = ''
      res.on('data', (d) => (text += d))
      res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, body: text }))
    })
    req.on('error', reject)
    req.end(body)
  })
}
const cookie = { cookie: `other=1; turnboard=${TOKEN}` }
const post = (path: string, body: unknown, headers: Record<string, string> = cookie) =>
  call(path, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) })

test('login trades the token for a cookie that scripts and other sites cannot use', async () => {
  const res = await post('/api/login', { token: TOKEN }, {})
  expect(res.status).toBe(204)
  expect(res.headers['set-cookie']).toEqual([`turnboard=${TOKEN}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`])
})

test.each([{ token: 'wrong' }, { token: 'b'.repeat(64) }, { token: 5 }, {}, null])('login refuses %j', async (body) => {
  const res = await post('/api/login', body, {})
  expect(res.status).toBe(401)
  expect(res.headers['set-cookie']).toBeUndefined()
})

test('nothing in the API answers without the cookie', async () => {
  for (const path of ['/api/board', '/api/events', '/api/anything']) {
    expect((await call(path)).status).toBe(401)
    expect((await call(path, { headers: { cookie: 'turnboard=wrong' } })).status).toBe(401)
  }
  expect((await post('/api/seen', { ids: ['a'] }, {})).status).toBe(401)
  expect((await post('/api/sessions/known/open', {}, {})).status).toBe(401)
  expect(seen).toEqual([])
})

test('refuses other host names and other sites', async () => {
  expect((await call('/', { headers: { host: 'evil.test:4747' } })).status).toBe(403)
  expect((await call('/api/board', { headers: { ...cookie, origin: 'http://evil.test' } })).status).toBe(403)
  expect((await call('/api/board', { headers: { ...cookie, origin: 'null' } })).status).toBe(403)
  expect((await call('/api/board', { headers: { ...cookie, origin: server.url } })).status).toBe(200)
})

test('is not reachable from the network', async () => {
  const lan = Object.values(networkInterfaces()).flat().find((i) => i && !i.internal && i.family === 'IPv4')
  if (!lan) return
  await expect(fetch(`http://${lan.address}:${new URL(server.url).port}/`)).rejects.toThrow()
})

test('serves the board', async () => {
  const res = await call('/api/board', { headers: cookie })
  expect(res.status).toBe(200)
  expect(JSON.parse(res.body)).toEqual(board('now'))
  expect(res.headers['cache-control']).toBe('no-store')
})

test('streams the board now and on every change', async () => {
  const abort = new AbortController()
  const res = await fetch(`${server.url}/api/events`, { headers: cookie, signal: abort.signal })
  expect(res.headers.get('content-type')).toBe('text/event-stream')
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
  const next = async () => JSON.parse((await reader.read()).value!.replace(/^data: /, ''))
  expect(await next()).toEqual(board('now'))
  for (const listener of listeners) listener(board('later'))
  expect(await next()).toEqual(board('later'))
  abort.abort()
  await expect.poll(() => listeners.size).toBe(0)
})

test('marks sessions as seen', async () => {
  expect((await post('/api/seen', { ids: ['a', 'b'] })).status).toBe(204)
  expect(seen).toEqual([['a', 'b']])
})

test.each(['{"ids":', '{"ids":"a"}', '{"ids":[1]}', '{}', 'null'])('refuses seen with %s', async (body) => {
  expect((await post('/api/seen', body)).status).toBe(400)
  expect(seen).toEqual([])
})

test('refuses a body over 64 KB', async () => {
  expect((await post('/api/seen', JSON.stringify({ ids: ['x'.repeat(65_536)] }))).status).toBe(413)
})

test.each([['known', 204], ['old-claude', 501], ['nope', 404]])('opening %s answers %d', async (id, status) => {
  expect((await post(`/api/sessions/${id}/open`, {})).status).toBe(status)
})

test('serves the page with a strict policy', async () => {
  const page = await call('/')
  expect(page).toMatchObject({ status: 200, body: '<h1>board</h1>' })
  expect(page.headers['content-type']).toBe('text/html; charset=utf-8')
  expect(page.headers['content-security-policy']).toContain("default-src 'self'")
  expect(page.headers['x-content-type-options']).toBe('nosniff')
  expect((await call('/assets/app.js?v=1')).headers['content-type']).toBe('text/javascript; charset=utf-8')
})

test.each([
  '/../secret.txt', '/../../../../../../etc/passwd', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/assets/..%2f..%2fsecret.txt',
  '/%', '/%00', '/assets', '/missing.js', '//etc/passwd',
])('does not serve %s', async (path) => {
  const res = await call(path)
  expect(res.status).toBe(404)
  expect(res.body).not.toMatch(/secret|root:/)
})
