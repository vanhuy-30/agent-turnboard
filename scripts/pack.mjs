// Builds release/package, then turnboard-<version>.tgz, which needs nothing else from npm.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { build } from 'esbuild'

const root = join(import.meta.dirname, '..')
const out = join(root, 'release/package')
const { version, description } = JSON.parse(readFileSync(join(root, 'plugin/.claude-plugin/plugin.json'), 'utf8'))

rmSync(join(root, 'release'), { recursive: true, force: true })
mkdirSync(join(out, 'market/.claude-plugin'), { recursive: true })
await build({
  entryPoints: { cli: join(root, 'packages/cli/src/index.ts'), daemon: join(root, 'packages/cli/src/daemon.ts') },
  outdir: out, outExtension: { '.js': '.mjs' }, bundle: true, platform: 'node', format: 'esm', target: 'node22',
  banner: { js: '#!/usr/bin/env node' }, logLevel: 'warning',
})
execFileSync('pnpm', ['--filter', '@turnboard/web', 'build', '--logLevel', 'warn'], { cwd: root, stdio: 'inherit' })

cpSync(join(root, 'packages/web/dist'), join(out, 'web'), { recursive: true })
cpSync(join(root, 'plugin'), join(out, 'market/turnboard'), { recursive: true })
for (const file of ['README.md', 'README.vi.md', 'LICENSE']) cpSync(join(root, file), join(out, file))
writeFileSync(join(out, 'THIRD_PARTY.md'), thirdParty())
const json = (file, value) => writeFileSync(join(out, file), JSON.stringify(value, null, 2) + '\n')
json('market/.claude-plugin/marketplace.json', {
  name: 'turnboard',
  owner: { name: 'Turnboard' },
  plugins: [{ name: 'turnboard', source: './turnboard', description }],
})
json('package.json', {
  name: 'turnboard',
  version,
  description: 'See which Claude Code sessions wait for you, as a small 3D restaurant',
  license: 'MIT',
  repository: 'github:vanhuy-30/agent-turnboard',
  type: 'module',
  bin: { turnboard: 'cli.mjs' },
  os: ['darwin'],
  engines: { node: '>=22.13' },
})
execFileSync('npm', ['pack', '--silent', '--pack-destination', join(root, 'release')], { cwd: out, stdio: 'inherit' })

/** The licences of what ends up inside the web page. */
function thirdParty() {
  const web = join(root, 'packages/web/node_modules')
  const reactDom = realpathSync(join(web, 'react-dom'))
  const folders = [
    ...['react', 'three', '@fontsource/barlow', '@fontsource/barlow-condensed'].map((name) => join(web, name)),
    reactDom,
    join(reactDom, '../scheduler'),
  ]
  const parts = folders.map((dir) => {
    const { name, version } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    return `## ${name} ${version}\n\n${readFileSync(join(dir, 'LICENSE'), 'utf8').trim()}\n`
  })
  return `# Third-party software in Turnboard\n\n${parts.join('\n')}`
}
