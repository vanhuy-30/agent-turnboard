import { test as base } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, renameSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DAEMON } from './bundle'

const TOKEN = 'e'.repeat(64)
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

/** A session that `claude agents` lists. */
type Live = { n: number; name: string; status: 'busy' | 'idle' | 'waiting' }
export type Turnboard = {
  url: string
  link: string
  say(n: number, message: string): void
  event(n: number, name: string, over?: object): void
}

export const test = base.extend<{ live: { sessions: Live[] }; turnboard: Turnboard }>({
  live: [{ sessions: [] }, { option: true }],
  turnboard: async ({ live }, use) => {
    const home = mkdtempSync(join(tmpdir(), 'turnboard-e2e-'))
    const spool = join(home, 'spool')
    mkdirSync(spool)
    const agents = live.sessions.map(({ n, name, status }) => ({ sessionId: uuid(n), cwd: '/code/shop-app', name, status, startedAt: Date.now() - 600_000 }))
    writeFileSync(join(home, 'agents.txt'), JSON.stringify(agents))
    writeFileSync(join(home, 'token'), TOKEN)
    writeFileSync(join(home, 'config.json'), JSON.stringify({ port: 0, claudeBin: join(import.meta.dirname, '../../daemon/test/fixtures/fake-claude.mjs') }))

    const daemon = spawn(process.execPath, [DAEMON, home, join(import.meta.dirname, '../dist')], {
      env: { ...process.env, FAKE_CLAUDE_DIR: home }, stdio: ['ignore', 'pipe', 'inherit'],
    })
    const url = await new Promise<string>((resolve, reject) => {
      daemon.stdout.once('data', (d) => resolve(String(d).trim()))
      daemon.once('exit', () => reject(new Error('The daemon stopped')))
    })

    let files = 0
    const event = (n: number, name: string, over: object = {}) => {
      const file = join(spool, `${++files}.json`)
      const body = {
        session_id: uuid(n), cwd: '/code/my-site', hook_event_name: name, tool_name: null, agent_id: null,
        last_assistant_message: '', background_types: [], auto_prompt: false, attended: '1', host_session_id: '', ...over,
      }
      writeFileSync(join(home, 'draft'), JSON.stringify(body))
      renameSync(join(home, 'draft'), file)
    }
    await use({ url, link: `${url}/#t=${TOKEN}`, event, say: (n, message) => event(n, 'Stop', { last_assistant_message: message }) })
    daemon.kill()
  },
})
