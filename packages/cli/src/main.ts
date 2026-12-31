import { t, type MessageKey } from '@turnboard/core'
import { readSettings, type Settings } from '@turnboard/daemon/settings'
import { runDoctor } from './doctor'
import { install, uninstall, versionOf } from './install'
import { startService, stopService } from './service'
import { urlOf, type System } from './system'

/** Returns the exit code. */
export async function main(args: string[], sys: System): Promise<number> {
  const at = args.indexOf('--lang')
  if (at >= 0) {
    const [, lang] = args.splice(at, 2)
    if (lang === 'en' || lang === 'vi') sys.lang = lang
  }
  const say = (key: MessageKey, vars = {}) => sys.print(t(sys.lang, key, vars))
  const [command = 'help'] = args

  switch (command) {
    case 'help':
    case '--help':
    case '-h':
      say('cli.usage')
      return 0
    case '--version':
    case '-v':
      sys.print(versionOf(sys.source))
      return 0
    case 'install':
      return install(sys)
    case 'uninstall':
      return uninstall(sys)
    case 'doctor':
      return doctor(sys)
    case 'start':
    case 'open':
    case 'stop':
    case 'status':
      break
    default:
      say('cli.unknown', { name: command })
      say('cli.usage')
      return 1
  }

  let settings: Settings
  try {
    settings = readSettings(sys.home)
  } catch {
    say('cli.not_installed')
    return 1
  }
  if (command === 'stop') {
    const stopped = await stopService(sys)
    say(stopped ? 'cli.did_stop' : 'cli.remove_partly', { parts: t(sys.lang, 'doctor.service') })
    return stopped ? 0 : 1
  }
  if (command === 'status') return status(sys, settings)

  if (!(await startService(sys, settings))) {
    say('cli.start_failed')
    return 1
  }
  if (command === 'start') say('cli.running', { url: urlOf(settings) })
  // What follows the # stays in the browser and is never sent or logged.
  else await sys.run('/usr/bin/open', [`${urlOf(settings)}/#t=${settings.token}`])
  return 0
}

async function status(sys: System, settings: Settings): Promise<number> {
  const board = await sys.askBoard(settings)
  if (typeof board === 'string') {
    sys.print(t(sys.lang, 'cli.stopped'))
    return 1
  }
  sys.print(t(sys.lang, 'cli.running', { url: urlOf(settings) }))
  sys.print(t(sys.lang, 'cli.counts', { waiting: board.waiting.length, working: board.working.length }))
  return 0
}

async function doctor(sys: System): Promise<number> {
  const checks = await runDoctor(sys)
  for (const { id, ok, detail, fix } of checks) {
    sys.print(`${ok ? '✓' : '✗'} ${t(sys.lang, `doctor.${id}` as MessageKey)}${detail && `: ${detail}`}`)
    if (fix) sys.print(`  ${fix}`)
  }
  const isWell = checks.every((c) => c.ok)
  if (isWell) sys.print(t(sys.lang, 'doctor.ok'))
  return isWell ? 0 : 1
}
