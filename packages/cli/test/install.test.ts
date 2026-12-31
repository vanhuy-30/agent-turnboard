import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { main } from '../src/main'
import { fakeMac } from './fake'

const LABEL = 'io.github.vanhuy-30.turnboard'
const mode = (path: string) => (statSync(path).mode & 0o777).toString(8)

test('sets up a private home, the plugin and a service that starts at login', async () => {
  const mac = fakeMac()
  const { home, userHome } = mac.sys
  expect(await main(['install'], mac.sys)).toBe(0)

  expect([mode(home), mode(join(home, 'spool')), mode(join(home, 'token')), mode(join(home, 'config.json'))]).toEqual(['700', '700', '600', '600'])
  expect(readFileSync(join(home, 'token'), 'utf8')).toMatch(/^[0-9a-f]{64}$/)
  expect(JSON.parse(readFileSync(join(home, 'config.json'), 'utf8'))).toEqual({ port: 4747, claudeBin: join(mac.bin, 'claude') })
  expect(readFileSync(join(home, 'app/web/index.html'), 'utf8')).toBe('web/index.html')
  expect(mac.claude.installPlugin).toHaveBeenCalledWith(join(home, 'app/market'))
  const plist = join(userHome, 'Library/LaunchAgents', `${LABEL}.plist`)
  expect(readFileSync(plist, 'utf8')).toContain(join(home, 'app/daemon.mjs'))
  expect(mac.calls).toContain(`launchctl bootstrap gui/501 ${plist}`)
  expect(mac.output()).toContain('Turnboard 1.2.3 is installed and running.')
})

test('installing again updates the app and keeps the token, the port and the data', async () => {
  const mac = fakeMac()
  const { home, source } = mac.sys
  await main(['install'], mac.sys)
  const token = readFileSync(join(home, 'token'), 'utf8')
  writeFileSync(join(home, 'config.json'), '{"port":5000,"claudeBin":"/old/claude"}')
  writeFileSync(join(home, 'turnboard.db'), 'data')
  writeFileSync(join(home, 'app/web/stale.js'), '')
  writeFileSync(join(source, 'web/index.html'), 'new')
  expect(await main(['install'], mac.sys)).toBe(0)
  expect(readFileSync(join(home, 'token'), 'utf8')).toBe(token)
  expect(JSON.parse(readFileSync(join(home, 'config.json'), 'utf8'))).toEqual({ port: 5000, claudeBin: join(mac.bin, 'claude') })
  expect(readFileSync(join(home, 'turnboard.db'), 'utf8')).toBe('data')
  expect(readFileSync(join(home, 'app/web/index.html'), 'utf8')).toBe('new')
  expect(existsSync(join(home, 'app/web/stale.js'))).toBe(false)
  expect(mac.calls.filter((c) => /boot/.test(c)).map((c) => c.split(' ')[1])).toEqual(['bootstrap', 'bootout', 'bootstrap'])
})

test.each([
  ['', '{"port":4747}', 4747],
  ['short', 'not json', 4747],
  ['a'.repeat(64), '{"port":"4748"}', 4748],
  ['a'.repeat(64), '{"port":99999}', 4747],
])('installing again repairs broken settings: token %j, config %j', async (token, config, port) => {
  const mac = fakeMac()
  const { home } = mac.sys
  await main(['install'], mac.sys)
  writeFileSync(join(home, 'token'), token)
  writeFileSync(join(home, 'config.json'), config)
  expect(await main(['install'], mac.sys)).toBe(0)
  expect(JSON.parse(readFileSync(join(home, 'config.json'), 'utf8')).port).toBe(port)
  const now = readFileSync(join(home, 'token'), 'utf8')
  expect(now).toMatch(/^[0-9a-f]{64}$/)
  if (token.length === 64) expect(now).toBe(token)
})

test('without starting at login, the service file stays out of LaunchAgents', async () => {
  const mac = fakeMac({ ask: async () => false })
  const { home, userHome } = mac.sys
  expect(await main(['install'], mac.sys)).toBe(0)
  const plist = join(home, `${LABEL}.plist`)
  expect(existsSync(join(userHome, 'Library/LaunchAgents', `${LABEL}.plist`))).toBe(false)
  expect(mac.calls).toContain(`launchctl bootstrap gui/501 ${plist}`)
})

test.each([
  [{ platform: 'linux' as const }, 'only works on macOS'],
  [{ nodeVersion: '22.9.0' }, 'Node 22.13'],
  [{ jq: '/nowhere/jq' }, 'jq'],
  [{ path: '/nowhere' }, 'Claude Code was not found'],
])('changes nothing when something is missing: %j', async (over, words) => {
  const mac = fakeMac(over)
  expect(await main(['install'], mac.sys)).toBe(1)
  expect(mac.output()).toContain(words)
  expect(existsSync(mac.sys.home)).toBe(false)
  expect(mac.calls).toEqual([])
})

test('says so when Claude Code refuses the plugin or the service does not answer', async () => {
  const refused = fakeMac()
  refused.claude.installPlugin.mockRejectedValueOnce(new Error('policy'))
  expect(await main(['install'], refused.sys)).toBe(1)
  expect(refused.output()).toContain('policy')
  const dead = fakeMac({ askBoard: async () => 'silent' })
  expect(await main(['install'], dead.sys)).toBe(1)
  expect(dead.output()).toContain('turnboard doctor')
})

test('uninstall removes everything but the data, unless asked to', async () => {
  const mac = fakeMac()
  const { home, userHome } = mac.sys
  await main(['install'], mac.sys)
  writeFileSync(join(home, 'turnboard.db'), 'data')
  expect(await main(['uninstall'], mac.sys)).toBe(0)
  expect(mac.isLoaded()).toBe(false)
  expect(mac.claude.removePlugin).toHaveBeenCalled()
  expect(existsSync(join(userHome, 'Library/LaunchAgents', `${LABEL}.plist`))).toBe(false)
  expect(['spool', 'app', 'turnboard.db', 'config.json'].map((f) => existsSync(join(home, f)))).toEqual([false, false, true, true])
  expect(mac.output()).toContain(home)

  await main(['install'], mac.sys)
  mac.sys.ask = async () => true
  writeFileSync(join(home, 'mine.txt'), 'not made by Turnboard')
  expect(await main(['uninstall'], mac.sys)).toBe(0)
  expect(existsSync(join(home, 'turnboard.db'))).toBe(false)
  expect(existsSync(join(home, 'mine.txt'))).toBe(true)
})

test('uninstall goes on when one part fails, and says which', async () => {
  const mac = fakeMac()
  await main(['install'], mac.sys)
  mac.claude.removePlugin.mockRejectedValueOnce(new Error('no'))
  expect(await main(['uninstall'], mac.sys)).toBe(1)
  expect(mac.isLoaded()).toBe(false)
  expect(mac.output()).toContain('Plugin in Claude Code')
})
