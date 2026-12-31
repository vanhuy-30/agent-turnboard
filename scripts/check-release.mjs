// Installs the packed file into a temporary folder, as a user would, and runs it from there.
// It touches neither ~/.turnboard nor Claude Code nor launchd.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, globSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const root = join(import.meta.dirname, '..')
const [tgz] = globSync('release/turnboard-*.tgz', { cwd: root })
assert(tgz, 'Run pnpm pack:release first')
const dir = mkdtempSync(join(tmpdir(), 'turnboard-release-'))
const home = join(dir, 'home')
const env = { ...process.env, TURNBOARD_HOME: home }
let daemon
try {
  execFileSync('npm', ['install', '--silent', '--offline', '--no-audit', '--no-fund', '-g', '--prefix', dir, join(root, tgz)], { stdio: 'inherit' })
  const app = join(dir, 'lib/node_modules/turnboard')
  const cli = join(dir, 'bin/turnboard')
  const run = (...args) => execFileSync(cli, args, { env, encoding: 'utf8' }).trim()

  assert.equal(`turnboard-${run('--version')}.tgz`, tgz.split('/').at(-1))
  assert.match(run('--lang', 'vi', '--help'), /Cách dùng/)
  assert(!existsSync(join(app, 'node_modules')), 'It must need no other package')
  for (const file of ['daemon.mjs', 'web/index.html', 'market/.claude-plugin/marketplace.json', 'market/turnboard/.claude-plugin/plugin.json', 'market/turnboard/hooks/hooks.json', 'market/turnboard/hooks/record.sh', 'README.vi.md', 'LICENSE', 'THIRD_PARTY.md']) {
    assert(existsSync(join(app, file)), `${file} is missing`)
  }

  mkdirSync(join(home, 'spool'), { recursive: true })
  const token = 'a'.repeat(64)
  writeFileSync(join(home, 'token'), token)
  writeFileSync(join(home, 'config.json'), JSON.stringify({ port: 0, claudeBin: '/usr/bin/false' }))
  daemon = spawn(process.execPath, [join(app, 'daemon.mjs')], { env, stdio: ['ignore', 'pipe', 'inherit'] })
  const url = await new Promise((resolve, reject) => {
    daemon.stdout.on('data', (d) => { const found = /http:\S+/.exec(String(d)); if (found) resolve(found[0]) })
    daemon.once('exit', () => reject(new Error('The daemon stopped')))
  })
  const page = await fetch(url)
  assert.equal(page.status, 200)
  assert.match(await page.text(), /<title>Turnboard/)
  assert.equal((await fetch(`${url}/api/board`)).status, 401)
  const board = await fetch(`${url}/api/board`, { headers: { cookie: `turnboard=${token}` } })
  assert.deepEqual((await board.json()).waiting, [])
  console.log(`${tgz} works`)
} finally {
  daemon?.kill()
  rmSync(dir, { recursive: true, force: true })
}
