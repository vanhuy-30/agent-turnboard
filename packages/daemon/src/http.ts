import { createHash, timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, sep } from 'node:path'
import { OpenUnsupported } from './claude'
import { UnknownSession, type Engine } from './engine'

const MAX_BODY = 65_536
const HEARTBEAT_MS = 30_000
const COOKIE = 'turnboard'
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
}

class HttpError extends Error {
  constructor(readonly status: number) {
    super()
  }
}

export async function startServer(o: { engine: Engine; token: string; port: number; webRoot: string }): Promise<{ url: string; close(): Promise<void> }> {
  const { engine, token, webRoot } = o
  let hosts: string[] = []

  const server = createServer((req, res) => {
    res.setHeader('Content-Security-Policy', "default-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cache-Control', 'no-store')
    handle(req, res).catch((error: unknown) => {
      if (!(error instanceof HttpError)) console.error('Request failed:', error)
      if (res.headersSent) res.destroy()
      else res.writeHead(error instanceof HttpError ? error.status : 500).end()
    })
  })

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    // A web page elsewhere can point its own host name at this machine, so check the name as well.
    if (!hosts.includes(req.headers.host ?? '')) throw new HttpError(403)
    const { origin } = req.headers
    if (origin !== undefined && !hosts.some((h) => origin === `http://${h}`)) throw new HttpError(403)

    const path = (req.url ?? '/').split('?')[0]!
    if (path.startsWith('/api/')) return api(`${req.method} ${path}`, req, res)
    if (req.method !== 'GET') throw new HttpError(404)
    return file(path, res)
  }

  async function api(route: string, req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (route === 'POST /api/login') {
      const body = await readJson(req)
      if (!isSecret(body?.token, token)) throw new HttpError(401)
      res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`)
      return void res.writeHead(204).end()
    }
    if (!isSecret(cookieOf(req), token)) throw new HttpError(401)

    if (route === 'GET /api/board') {
      return void res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(engine.board()))
    }
    if (route === 'GET /api/events') return events(res)
    if (route === 'POST /api/seen') {
      const ids = (await readJson(req))?.ids
      if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string')) throw new HttpError(400)
      engine.markSeen(ids)
      return void res.writeHead(204).end()
    }
    const open = /^POST \/api\/sessions\/([\w-]+)\/open$/.exec(route)
    if (open) {
      await engine.open(open[1]!).catch((error: unknown) => {
        if (error instanceof OpenUnsupported) throw new HttpError(501)
        if (error instanceof UnknownSession) throw new HttpError(404)
        throw error
      })
      return void res.writeHead(204).end()
    }
    throw new HttpError(404)
  }

  function events(res: ServerResponse): void {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    const send = (board: unknown) => void res.write(`data: ${JSON.stringify(board)}\n\n`)
    const off = engine.onChange(send)
    const heartbeat = setInterval(() => res.write(':\n\n'), HEARTBEAT_MS)
    res.on('close', () => {
      off()
      clearInterval(heartbeat)
    })
    send(engine.board())
  }

  async function file(path: string, res: ServerResponse): Promise<void> {
    const full = join(webRoot, decode(path === '/' ? '/index.html' : path))
    if (!full.startsWith(webRoot + sep) || full.includes('\0')) throw new HttpError(404)
    const content = await readFile(full).catch(() => {
      throw new HttpError(404)
    })
    res.writeHead(200, { 'Content-Type': TYPES[extname(full)] ?? 'application/octet-stream' }).end(content)
  }

  await new Promise<void>((resolve, reject) => {
    server.once('error', (error: NodeJS.ErrnoException) =>
      reject(error.code === 'EADDRINUSE' ? new Error(`Port ${o.port} is already in use`) : error))
    server.listen(o.port, '127.0.0.1', resolve)
  })
  const { port } = server.address() as AddressInfo
  hosts = [`127.0.0.1:${port}`, `localhost:${port}`]

  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => {
      server.close(() => resolve())
      server.closeAllConnections()
    }),
  }
}

function isSecret(value: unknown, secret: string): boolean {
  const hash = (s: string) => createHash('sha256').update(s).digest()
  return typeof value === 'string' && timingSafeEqual(hash(value), hash(secret))
}

function cookieOf(req: IncomingMessage): string | undefined {
  const pair = req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))
  return pair?.slice(COOKIE.length + 1)
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown> | null> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > MAX_BODY) throw new HttpError(413)
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400)
  }
}

function decode(path: string): string {
  try {
    return decodeURIComponent(path)
  } catch {
    throw new HttpError(404)
  }
}
