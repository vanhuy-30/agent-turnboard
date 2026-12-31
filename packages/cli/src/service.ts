import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Settings } from '@turnboard/daemon/settings'
import { exists, type System } from './system'

const LABEL = 'io.github.vanhuy-30.turnboard'
const LAUNCHCTL = '/bin/launchctl'
const SYSTEM_PATH = '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin'

const escape = (text: string) => text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)

export function buildPlist(o: { node: string; entry: string; home: string; path: string }): string {
  const string = (text: string) => `<string>${escape(text)}</string>`
  const log = string(join(o.home, 'daemon.log'))
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>${string(LABEL)}
  <key>ProgramArguments</key><array>${string(o.node)}${string(o.entry)}</array>
  <key>EnvironmentVariables</key><dict>
    <key>TURNBOARD_HOME</key>${string(o.home)}
    <key>PATH</key>${string(o.path)}
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>StandardOutPath</key>${log}
  <key>StandardErrorPath</key>${log}
</dict>
</plist>
`
}

const target = (sys: System) => `gui/${sys.uid}/${LABEL}`
/** macOS starts what lies in LaunchAgents at login. Kept elsewhere, the same file starts only when asked. */
const places = (sys: System) => ({ atLogin: join(sys.userHome, 'Library/LaunchAgents', `${LABEL}.plist`), onRequest: join(sys.home, `${LABEL}.plist`) })

export const servicePlist = (sys: System): string | undefined => Object.values(places(sys)).find((file) => exists(file))

export function writeService(sys: System, o: { atLogin: boolean; claudeBin: string }) {
  removeServiceFiles(sys)
  const file = o.atLogin ? places(sys).atLogin : places(sys).onRequest
  mkdirSync(dirname(file), { recursive: true })
  const path = [dirname(o.claudeBin), dirname(sys.node), SYSTEM_PATH].join(':')
  writeFileSync(file, buildPlist({ node: sys.node, entry: join(sys.home, 'app/daemon.mjs'), home: sys.home, path }))
}

export function removeServiceFiles(sys: System) {
  for (const file of Object.values(places(sys))) rmSync(file, { force: true })
}

export async function stopService(sys: System): Promise<boolean> {
  const isLoaded = () => sys.run(LAUNCHCTL, ['print', target(sys)])
  if (!(await isLoaded())) return true
  await sys.run(LAUNCHCTL, ['bootout', target(sys)])
  // The service leaves a moment later, and cannot be started again before that.
  for (let i = 0; i < 50; i++) {
    if (!(await isLoaded())) return true
    await sys.pause(100)
  }
  return false
}

/** Whether Turnboard answers in the end. */
export async function startService(sys: System, settings: Settings): Promise<boolean> {
  const answers = async () => typeof (await sys.askBoard(settings)) === 'object'
  if (await answers()) return true
  const plist = servicePlist(sys)
  if (!plist) return false
  await stopService(sys)
  await sys.run(LAUNCHCTL, ['bootstrap', `gui/${sys.uid}`, plist])
  for (let i = 0; i < 40; i++) {
    if (await answers()) return true
    await sys.pause(250)
  }
  return false
}
