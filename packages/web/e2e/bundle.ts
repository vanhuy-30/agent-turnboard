import { build } from 'esbuild'
import { join } from 'node:path'

/** One plain file, so the tests can run the real daemon as its own process. */
export const DAEMON = join(import.meta.dirname, '../node_modules/.cache/daemon.mjs')

export default async function bundle() {
  await build({
    stdin: {
      contents: `import { runDaemon } from '@turnboard/daemon'
const [home, webRoot] = process.argv.slice(2)
console.log((await runDaemon({ home, webRoot })).url)`,
      resolveDir: import.meta.dirname,
    },
    bundle: true, platform: 'node', format: 'esm', target: 'node22', outfile: DAEMON, logLevel: 'error',
  })
}
