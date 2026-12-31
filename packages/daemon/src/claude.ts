import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { LiveSession } from '@turnboard/core'

const run = promisify(execFile)
const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
const SESSION_ID = new RegExp(`^${UUID}$`, 'i')
const HOST_SESSION_ID = new RegExp(`^local_${UUID}$`, 'i')
const STATUSES = ['busy', 'waiting', 'idle'] as const

export type OpenTarget = { sessionId: string; hostSessionId: string | null; cwd: string }

/** Every call to Claude Code goes through here, since its output can change between versions. */
export interface Claude {
  version(): Promise<string>
  listSessions(): Promise<LiveSession[]>
  open(s: OpenTarget): Promise<void>
}

export class OpenUnsupported extends Error {}

export function createClaude(bin: string, { opener = '/usr/bin/open', timeoutMs = 5000 } = {}): Claude {
  const claude = async (args: string[], cwd?: string) =>
    (await run(bin, args, { cwd, timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: 10_000_000 })).stdout

  return {
    version: async () => (await claude(['--version'])).trim(),

    async listSessions() {
      const rows: unknown = JSON.parse(await claude(['agents', '--json']))
      if (!Array.isArray(rows)) throw new Error('Unexpected output from `claude agents --json`')
      return rows.flatMap(toLiveSession)
    },

    async open({ sessionId, hostSessionId, cwd }) {
      if (!SESSION_ID.test(sessionId) || (hostSessionId !== null && !HOST_SESSION_ID.test(hostSessionId))) {
        throw new Error('Invalid session id')
      }
      try {
        // This link is not documented. It opens the very session, without making a copy.
        if (hostSessionId) await run(opener, [`claude://claude.ai/epitaxy/${hostSessionId}`], { timeout: timeoutMs })
        else await claude(['--desktop', '--resume', sessionId], cwd)
      } catch (cause) {
        throw new OpenUnsupported('Could not open the session', { cause })
      }
    },
  }
}

function toLiveSession(row: unknown): LiveSession[] {
  if (typeof row !== 'object' || row === null) return []
  const { sessionId, cwd, name, status, startedAt } = row as Record<string, unknown>
  if (typeof sessionId !== 'string' || typeof cwd !== 'string') return []
  return [{
    sessionId,
    cwd,
    name: typeof name === 'string' && name ? name : null,
    status: STATUSES.find((s) => s === status) ?? 'unknown',
    startedAt: typeof startedAt === 'number' ? startedAt : Date.now(),
  }]
}
