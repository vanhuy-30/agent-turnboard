import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createClaude } from './claude'
import { createEngine } from './engine'
import { startServer } from './http'
import { openStore } from './store'

export const DEFAULT_PORT = 4747

export async function runDaemon({ home, webRoot }: { home: string; webRoot: string }): Promise<{ url: string; stop(): Promise<void> }> {
  const { port, claudeBin, token } = readSettings(home)
  const spoolDir = join(home, 'spool')
  mkdirSync(spoolDir, { recursive: true, mode: 0o700 })

  const engine = createEngine({ store: openStore(join(home, 'turnboard.db')), claude: createClaude(claudeBin), spoolDir })
  // Take the port first: a second daemon must not touch events or sessions.
  const server = await startServer({ engine, token, port, webRoot }).catch(async (error: unknown) => {
    await engine.stop()
    throw error
  })
  await engine.start()
  return {
    url: server.url,
    async stop() {
      await server.close()
      await engine.stop()
    },
  }
}

function readSettings(home: string): { port: number; claudeBin: string; token: string } {
  try {
    const config = JSON.parse(readFileSync(join(home, 'config.json'), 'utf8')) as Record<string, unknown>
    const token = readFileSync(join(home, 'token'), 'utf8').trim()
    const { port = DEFAULT_PORT, claudeBin } = config
    if (token.length < 32 || typeof claudeBin !== 'string' || typeof port !== 'number') throw new Error('incomplete settings')
    return { port, claudeBin, token }
  } catch (cause) {
    throw new Error(`Settings in ${home} cannot be used. Run \`turnboard install\` again.`, { cause })
  }
}
