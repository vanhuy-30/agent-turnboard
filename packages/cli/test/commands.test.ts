import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { runDoctor } from '../src/doctor'
import { main } from '../src/main'
import { buildPlist } from '../src/service'
import { fakeMac } from './fake'

async function installed(over = {}) {
  const mac = fakeMac(over)
  await main(['install'], mac.sys)
  mac.calls.length = mac.printed.length = 0
  return mac
}
const failing = async (mac: Awaited<ReturnType<typeof installed>>) => (await runDoctor(mac.sys)).filter((c) => !c.ok).map((c) => c.id)

test('the service file is valid, restarts after a crash only, and escapes its paths', () => {
  const plist = buildPlist({ node: '/opt/a & b/node', entry: '/x/<daemon>.mjs', home: '/x', path: '/a:/b' })
  const file = join(mkdtempSync(join(tmpdir(), 'turnboard-')), 'a.plist')
  writeFileSync(file, plist)
  const json = JSON.parse(execFileSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', file], { encoding: 'utf8' }))
  expect(json).toMatchObject({
    Label: 'io.github.vanhuy-30.turnboard', ProgramArguments: ['/opt/a & b/node', '/x/<daemon>.mjs'], RunAtLoad: true,
    KeepAlive: { SuccessfulExit: false }, EnvironmentVariables: { TURNBOARD_HOME: '/x', PATH: '/a:/b' },
  })
})

test('stop, start and status', async () => {
  const mac = await installed()
  expect(await main(['status'], mac.sys)).toBe(0)
  expect(mac.output()).toContain('2 waiting for you, 1 running.')
  expect(await main(['stop'], mac.sys)).toBe(0)
  expect(mac.isLoaded()).toBe(false)
  expect(await main(['status'], mac.sys)).toBe(1)
  expect(await main(['start'], mac.sys)).toBe(0)
  expect(mac.isLoaded()).toBe(true)
  mac.calls.length = 0
  expect(await main(['start'], mac.sys)).toBe(0)
  expect(mac.calls.some((c) => c.includes('bootstrap'))).toBe(false)
})

test('open hands the token to the browser behind the #, and starts Turnboard first if needed', async () => {
  const mac = await installed()
  await main(['stop'], mac.sys)
  expect(await main(['open'], mac.sys)).toBe(0)
  const token = readFileSync(join(mac.sys.home, 'token'), 'utf8')
  expect(mac.calls.at(-1)).toBe(`open http://127.0.0.1:4747/#t=${token}`)
  expect(mac.isLoaded()).toBe(true)
})

test.each(['open', 'start', 'status'])('%s before installing says what to do', async (command) => {
  const mac = fakeMac()
  expect(await main([command], mac.sys)).toBe(1)
  expect(mac.output()).toContain('turnboard install')
})

test('doctor is happy after installing', async () => {
  const mac = await installed()
  expect(await failing(mac)).toEqual([])
  expect(await main(['doctor'], mac.sys)).toBe(0)
  expect(mac.output()).toContain('Everything works.')
})

test('doctor points at each broken part', async () => {
  const mac = await installed()
  const { sys, claude } = mac
  sys.jq = '/nowhere/jq'
  expect(await failing(mac)).toEqual(['jq'])
  sys.jq = '/bin/sh'

  claude.version.mockRejectedValueOnce(new Error('gone'))
  expect(await failing(mac)).toContain('claude')
  claude.listSessions.mockRejectedValueOnce(new Error('unknown option --json'))
  expect(await failing(mac)).toEqual(['sessions'])
  claude.hasPlugin.mockResolvedValueOnce(false)
  expect(await failing(mac)).toEqual(['plugin'])

  const plist = join(sys.userHome, 'Library/LaunchAgents/io.github.vanhuy-30.turnboard.plist')
  const good = readFileSync(plist, 'utf8')
  writeFileSync(plist, good.replace(process.execPath, '/old/node'))
  expect((await runDoctor(sys)).find((c) => !c.ok)).toMatchObject({ id: 'service', detail: '/old/node is missing' })
  writeFileSync(plist, good)

  const old = join(sys.home, 'spool/a.json')
  writeFileSync(old, '{}')
  utimesSync(old, new Date(0), new Date(0))
  expect(await failing(mac)).toEqual(['spool'])
  rmSync(old)

  sys.askBoard = async () => 'silent'
  expect(await failing(mac)).toEqual(['daemon'])
  sys.askBoard = async () => 'stranger'
  expect((await runDoctor(sys)).find((c) => !c.ok)).toMatchObject({ id: 'daemon', detail: 'port 4747 belongs to another program' })
  expect(await main(['doctor'], sys)).toBe(1)
  expect(mac.output()).toContain('Set another "port"')
})

test('doctor before installing', async () => {
  const mac = fakeMac()
  expect(await main(['doctor'], mac.sys)).toBe(1)
  expect(mac.output()).toContain('Run: turnboard install')
})

test('help, version, language and unknown commands', async () => {
  const mac = fakeMac()
  expect(await main(['--version'], mac.sys)).toBe(0)
  expect(mac.output()).toBe('1.2.3')
  expect(await main([], mac.sys)).toBe(0)
  expect(mac.output()).toContain('Usage: turnboard')
  expect(await main(['--lang', 'vi', 'dance'], mac.sys)).toBe(1)
  expect(mac.output()).toContain('Không có lệnh "dance".')
})
