import { execFile, execFileSync } from 'node:child_process'
import { accessSync, constants } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { setTimeout } from 'node:timers/promises'
import type { Board, Lang } from '@turnboard/core'
import { createClaude, type Claude } from '@turnboard/daemon/claude'
import { turnboardHome } from '@turnboard/daemon/paths'
import type { Settings } from '@turnboard/daemon/settings'

/** Everything the commands need from the machine, so tests can stand in for it. */
export type System = {
  platform: NodeJS.Platform
  nodeVersion: string
  node: string
  uid: number
  lang: Lang
  /** The unpacked package: cli.mjs, daemon.mjs, web/ and market/. */
  source: string
  userHome: string
  home: string
  path: string
  jq: string
  claude(bin: string): Claude
  /** Whether the command succeeded. */
  run(file: string, args: string[]): Promise<boolean>
  ask(question: string, fallback: boolean): Promise<boolean>
  print(text: string): void
  /** `stranger`: something else answers on that port. */
  askBoard(s: Settings): Promise<Board | 'silent' | 'stranger'>
  pause(ms: number): Promise<void>
}

export const urlOf = ({ port }: Pick<Settings, 'port'>) => `http://127.0.0.1:${port}`

export function realSystem(source: string, labels: (lang: Lang, isYes: boolean) => string): System {
  const lang = systemLang()
  return {
    platform: process.platform,
    nodeVersion: process.versions.node,
    node: process.execPath,
    uid: process.getuid?.() ?? 0,
    lang,
    source,
    userHome: homedir(),
    home: turnboardHome(),
    path: process.env.PATH ?? '',
    jq: '/usr/bin/jq',
    claude: (bin) => createClaude(bin),
    run: (file, args) => new Promise((resolve) => execFile(file, args, (error) => resolve(!error))),
    print: (text) => console.log(text),
    pause: (ms) => setTimeout(ms),

    async ask(question, fallback) {
      if (!process.stdin.isTTY) return fallback
      const terminal = createInterface({ input: process.stdin, output: process.stdout })
      const answer = (await terminal.question(`${question} [${labels(this.lang, fallback)}] `)).trim().toLowerCase()
      terminal.close()
      return answer ? ['y', 'yes', 'c', 'có', 'co'].includes(answer.normalize('NFC')) : fallback
    },

    async askBoard(settings) {
      try {
        const res = await fetch(`${urlOf(settings)}/api/board`, { headers: { cookie: `turnboard=${settings.token}` }, signal: AbortSignal.timeout(3000) })
        const board = res.ok ? ((await res.json()) as Partial<Board>) : null
        return Array.isArray(board?.waiting) ? (board as Board) : 'stranger'
      } catch (error) {
        return error instanceof SyntaxError ? 'stranger' : 'silent'
      }
    },
  }
}

/** The first of our languages in the user's own order. A terminal's LANG often says nothing about it. */
function systemLang(): Lang {
  try {
    const list = execFileSync('/usr/bin/defaults', ['read', '-g', 'AppleLanguages'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    return /\b(en|vi)\b/.exec(list)?.[1] === 'vi' ? 'vi' : 'en'
  } catch {
    return 'en'
  }
}

export function exists(path: string, how = constants.F_OK): boolean {
  try {
    accessSync(path, how)
    return true
  } catch {
    return false
  }
}

export const findOnPath = (name: string, path: string): string | undefined =>
  path.split(delimiter).filter((dir) => dir.startsWith('/')).map((dir) => join(dir, name)).find((file) => exists(file, constants.X_OK))
