import { mkdtempSync, writeFileSync } from 'node:fs'
import { createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { runDaemon } from '../src/main'

const FAKE = join(import.meta.dirname, 'fixtures/fake-claude.mjs')

function newHome(config: object | string, token = 'a'.repeat(64)) {
  const home = mkdtempSync(join(tmpdir(), 'turnboard-'))
  process.env.FAKE_CLAUDE_DIR = home
  writeFileSync(join(home, 'agents.txt'), '[]')
  writeFileSync(join(home, 'config.json'), typeof config === 'string' ? config : JSON.stringify(config))
  writeFileSync(join(home, 'token'), `${token}\n`)
  return home
}

test('runs with the installed settings and stops cleanly', async () => {
  const home = newHome({ port: 0, claudeBin: FAKE })
  const daemon = await runDaemon({ home, webRoot: home })
  const board = await fetch(`${daemon.url}/api/board`, { headers: { cookie: `turnboard=${'a'.repeat(64)}` } })
  expect(await board.json()).toEqual({ waiting: [], old: [], working: [] })
  await daemon.stop()
  await expect(fetch(daemon.url)).rejects.toThrow()
})

test('says which port is taken', async () => {
  const other = createServer().listen(0, '127.0.0.1')
  await new Promise((r) => other.on('listening', r))
  const { port } = other.address() as AddressInfo
  await expect(runDaemon({ home: newHome({ port, claudeBin: FAKE }), webRoot: '/' })).rejects.toThrow(`Port ${port} is already in use`)
  other.close()
})

test.each([['broken config', '{', 'a'.repeat(64)], ['no claude path', {}, 'a'.repeat(64)], ['an empty token', { claudeBin: FAKE }, '']])(
  'refuses to start with %s', async (_name, config, token) => {
    await expect(runDaemon({ home: newHome(config, token), webRoot: '/' })).rejects.toThrow('turnboard install')
  })
