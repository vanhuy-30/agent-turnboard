import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { createClaude } from './claude'
import { createEngine } from './engine'
import { startServer } from './http'
import { readSettings } from './settings'
import { openStore } from './store'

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
