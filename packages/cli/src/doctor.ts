import { execFileSync } from 'node:child_process'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { t, type MessageKey } from '@turnboard/core'
import { readSettings, type Settings } from '@turnboard/daemon/settings'
import { isNodeNew, NODE_NEEDED } from './install'
import { servicePlist } from './service'
import { exists, urlOf, type System } from './system'

const STALE_MS = 60_000

export type Check = { id: string; ok: boolean; detail: string; fix?: string }

export async function runDoctor(sys: System): Promise<Check[]> {
  const text = (key: MessageKey, vars = {}) => t(sys.lang, key, vars)
  const missing = (path: string) => text('doctor.missing', { path })
  const reinstall = text('doctor.fix_install')
  const check = (id: string, ok: boolean, detail: string, fix: string): Check => (ok ? { id, ok, detail } : { id, ok, detail, fix })

  const checks = [
    check('node', isNodeNew(sys.nodeVersion), sys.nodeVersion, text('doctor.fix_node', { need: NODE_NEEDED })),
    check('jq', exists(sys.jq), exists(sys.jq) ? sys.jq : missing(sys.jq), text('doctor.fix_jq')),
  ]
  let settings: Settings
  try {
    settings = readSettings(sys.home)
  } catch {
    return [...checks, check('service', false, text('doctor.off'), reinstall)]
  }

  const claude = sys.claude(settings.claudeBin)
  const version = await claude.version().catch(() => null)
  checks.push(check('claude', version !== null, version ?? missing(settings.claudeBin), text('doctor.fix_claude')))
  if (version !== null) {
    const isOn = await claude.hasPlugin().catch(() => false)
    checks.push(check('plugin', isOn, isOn ? '' : text('doctor.off'), reinstall))
    const canList = await claude.listSessions().then(() => true, () => false)
    checks.push(check('sessions', canList, canList ? '' : text('doctor.no_list'), text('doctor.fix_update')))
  }

  const lost = lostServiceFile(sys)
  checks.push(check('service', lost === null, lost === null ? '' : lost ? missing(lost) : text('doctor.off'), reinstall))

  const answer = await sys.askBoard(settings)
  const config = join(sys.home, 'config.json')
  if (answer === 'stranger') {
    checks.push(check('daemon', false, text('doctor.port_taken', { port: settings.port }), text('doctor.fix_port', { port: settings.port, file: config })))
  } else {
    const isUp = answer !== 'silent'
    checks.push(check('daemon', isUp, isUp ? urlOf(settings) : text('doctor.no_answer', { url: urlOf(settings) }), text('doctor.fix_start')))
  }

  const stale = countStale(join(sys.home, 'spool'))
  checks.push(check('spool', stale === 0, stale ? text('doctor.stale', { n: stale }) : '', text('doctor.fix_log', { file: join(sys.home, 'daemon.log') })))
  return checks
}

/** The first file the service needs but cannot find, '' without a service, null when all is well. */
function lostServiceFile(sys: System): string | null {
  const plist = servicePlist(sys)
  if (!plist) return ''
  try {
    const json = execFileSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', plist], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    const { ProgramArguments } = JSON.parse(json) as { ProgramArguments: string[] }
    return ProgramArguments.find((file) => !exists(file)) ?? null
  } catch {
    return plist
  }
}

function countStale(spool: string): number {
  if (!exists(spool)) return 0
  const limit = Date.now() - STALE_MS
  return readdirSync(spool).filter((name) => name.endsWith('.json') && (statSync(join(spool, name), { throwIfNoEntry: false })?.mtimeMs ?? limit) < limit).length
}
