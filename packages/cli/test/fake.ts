import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Claude } from '@turnboard/daemon/claude'
import { vi } from 'vitest'
import type { System } from '../src/system'

/** A Mac with nothing installed but Claude Code, as far as the CLI can tell. */
export function fakeMac(over: Partial<System> = {}) {
  const root = mkdtempSync(join(tmpdir(), 'turnboard-cli-'))
  const userHome = join(root, 'user')
  const source = join(root, 'package')
  const bin = join(root, 'bin')
  for (const dir of [userHome, join(source, 'web'), join(source, 'market/turnboard'), bin]) mkdirSync(dir, { recursive: true })
  for (const f of ['cli.mjs', 'daemon.mjs', 'web/index.html', 'market/turnboard/hook.sh']) writeFileSync(join(source, f), f)
  writeFileSync(join(source, 'package.json'), '{"version":"1.2.3"}')
  writeFileSync(join(bin, 'claude'), '#!/bin/sh\n')
  chmodSync(join(bin, 'claude'), 0o755)

  const calls: string[] = []
  let loaded = false
  const printed: string[] = []
  const claude = {
    version: vi.fn(async () => '2.1.358'), listSessions: vi.fn<Claude['listSessions']>(async () => []), open: vi.fn(),
    installPlugin: vi.fn<Claude['installPlugin']>(async () => {}), removePlugin: vi.fn<Claude['removePlugin']>(async () => {}), hasPlugin: vi.fn(async () => true),
  }
  const sys: System = {
    platform: 'darwin', nodeVersion: '22.15.0', node: process.execPath, uid: 501, lang: 'en', source,
    userHome, home: join(userHome, '.turnboard'), path: `/nowhere:${bin}`, jq: '/bin/sh',
    claude: () => claude,
    run: async (file, args) => {
      const line = [file.split('/').at(-1), ...args].join(' ')
      calls.push(line)
      if (line.startsWith('launchctl bootstrap')) loaded = true
      if (line.startsWith('launchctl bootout')) loaded = false
      return line.startsWith('launchctl print') ? loaded : true
    },
    ask: vi.fn(async (_question: string, fallback: boolean) => fallback),
    print: (text) => void printed.push(text),
    askBoard: vi.fn(async () => (loaded ? { waiting: [{}, {}], working: [{}], old: [] } : 'silent') as Awaited<ReturnType<System['askBoard']>>),
    pause: async () => {},
    ...over,
  }
  return { sys, claude, calls, printed, root, bin, output: () => printed.join('\n'), isLoaded: () => loaded }
}
