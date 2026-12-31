import { statSync, truncateSync } from 'node:fs'
import { join } from 'node:path'
import { runDaemon, turnboardHome } from '@turnboard/daemon'

const MAX_LOG_BYTES = 1_000_000

const home = turnboardHome()
const log = join(home, 'daemon.log')
if ((statSync(log, { throwIfNoEntry: false })?.size ?? 0) > MAX_LOG_BYTES) truncateSync(log)

const daemon = await runDaemon({ home, webRoot: join(import.meta.dirname, 'web') })
console.log(`${new Date().toISOString()} Turnboard runs at ${daemon.url}`)
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => void daemon.stop().then(() => process.exit(0)))
