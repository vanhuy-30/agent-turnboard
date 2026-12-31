import { randomBytes } from 'node:crypto'
import { chmodSync, cpSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { t, type MessageKey } from '@turnboard/core'
import { DEFAULT_PORT, isPort, isToken, readSettings } from '@turnboard/daemon/settings'
import { removeServiceFiles, startService, stopService, writeService } from './service'
import { exists, findOnPath, type System } from './system'

export const NODE_NEEDED = '22.13'
const APP_FILES = ['package.json', 'cli.mjs', 'daemon.mjs', 'web', 'market']

export function isNodeNew(version: string): boolean {
  const [major = 0, minor = 0] = version.split('.').map(Number)
  const [needMajor = 0, needMinor = 0] = NODE_NEEDED.split('.').map(Number)
  return major > needMajor || (major === needMajor && minor >= needMinor)
}

export const versionOf = (source: string): string => JSON.parse(readFileSync(join(source, 'package.json'), 'utf8')).version

export async function install(sys: System): Promise<number> {
  const say = (key: MessageKey, vars = {}) => sys.print(t(sys.lang, key, vars))
  const claudeBin = findOnPath('claude', sys.path)
  if (sys.platform !== 'darwin') return (say('cli.need_mac'), 1)
  if (!isNodeNew(sys.nodeVersion)) return (say('cli.need_node', { need: NODE_NEEDED, have: sys.nodeVersion }), 1)
  if (!exists(sys.jq)) return (say('cli.need_jq'), 1)
  if (!claudeBin) return (say('cli.need_claude'), 1)
  const atLogin = await sys.ask(t(sys.lang, 'cli.ask_login'), true)

  await stopService(sys)
  prepareHome(sys, claudeBin)
  copyApp(sys)
  try {
    await sys.claude(claudeBin).installPlugin(join(sys.home, 'app/market'))
  } catch (error) {
    say('cli.plugin_failed', { error: error instanceof Error ? error.message : String(error) })
    return 1
  }
  writeService(sys, { atLogin, claudeBin })
  if (!(await startService(sys, readSettings(sys.home)))) return (say('cli.start_failed'), 1)
  say('cli.installed', { version: versionOf(sys.source) })
  return 0
}

function prepareHome({ home }: System, claudeBin: string) {
  for (const dir of [home, join(home, 'spool')]) {
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    chmodSync(dir, 0o700)
  }
  const token = join(home, 'token')
  if (!isToken(readText(token))) writeFileSync(token, randomBytes(32).toString('hex'), { mode: 0o600 })
  const config = join(home, 'config.json')
  const kept = readConfig(config)
  const port = Number(kept.port ?? NaN)
  writeFileSync(config, JSON.stringify({ ...kept, port: isPort(port) ? port : DEFAULT_PORT, claudeBin }, null, 2), { mode: 0o600 })
  for (const file of [token, config]) chmodSync(file, 0o600)
}

function readText(file: string): string {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return ''
  }
}

function readConfig(file: string): Record<string, unknown> {
  try {
    const config: unknown = JSON.parse(readText(file))
    return typeof config === 'object' && config !== null ? { ...config } : {}
  } catch {
    return {}
  }
}

/** The service and the plugin run from this copy, so they survive a change of Node version or an npm clean-up. */
function copyApp({ home, source }: System) {
  const app = join(home, 'app')
  if (resolve(source) === app) return
  const fresh = join(home, 'app.new')
  rmSync(fresh, { recursive: true, force: true })
  mkdirSync(fresh)
  for (const file of APP_FILES) cpSync(join(source, file), join(fresh, file), { recursive: true })
  rmSync(app, { recursive: true, force: true })
  renameSync(fresh, app)
}

export async function uninstall(sys: System): Promise<number> {
  const say = (key: MessageKey, vars = {}) => sys.print(t(sys.lang, key, vars))
  if (!exists(sys.home)) return (say('cli.not_installed'), 1)
  const deleteData = await sys.ask(t(sys.lang, 'cli.ask_delete', { home: sys.home }), false)
  const stuck: MessageKey[] = []

  if (!(await stopService(sys))) stuck.push('doctor.service')
  removeServiceFiles(sys)
  try {
    const claudeBin = findOnPath('claude', sys.path) ?? readSettings(sys.home).claudeBin
    await sys.claude(claudeBin).removePlugin()
  } catch {
    stuck.push('doctor.plugin')
  }
  // Only what Turnboard made: this folder can be set to any path.
  const made = ['app', 'app.new', 'spool', 'daemon.log']
  const data = ['turnboard.db', 'turnboard.db-wal', 'turnboard.db-shm', 'config.json', 'token']
  for (const name of deleteData ? [...made, ...data] : made) rmSync(join(sys.home, name), { recursive: true, force: true })

  if (stuck.length) say('cli.remove_partly', { parts: stuck.map((key) => t(sys.lang, key)).join(', ') })
  else say('cli.removed')
  if (!deleteData) say('cli.kept', { home: sys.home })
  say('cli.remove_package')
  return stuck.length ? 1 : 0
}
