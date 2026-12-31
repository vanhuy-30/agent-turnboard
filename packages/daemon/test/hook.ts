import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const HOOK = join(import.meta.dirname, '../../../plugin/hooks/record.sh')

export const fixture = (name: string) => readFileSync(join(import.meta.dirname, `fixtures/hooks/${name}.json`), 'utf8')

export function tempHome({ spool = true } = {}): string {
  const home = mkdtempSync(join(tmpdir(), 'turnboard-'))
  if (spool) mkdirSync(join(home, '.turnboard/spool'), { recursive: true })
  return home
}

export function runHook(home: string, input: string, env: Record<string, string> = {}, script = HOOK) {
  return new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve) => {
    const child = spawn('/bin/sh', [script], { env: { HOME: home, PATH: '/usr/bin:/bin', ...env } })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (d) => (stdout += d))
    child.stderr.on('data', (d) => (stderr += d))
    child.on('close', (code) => resolve({ code, stdout, stderr }))
    child.stdin.on('error', () => {})
    child.stdin.end(input)
  })
}

export const spoolFiles = (home: string) => readdirSync(join(home, '.turnboard/spool'))

/** What the hook writes for a real Claude Code payload. */
export async function recorded(name: string, over: object = {}, env: Record<string, string> = {}): Promise<Record<string, unknown>> {
  const home = tempHome()
  await runHook(home, JSON.stringify({ ...JSON.parse(fixture(name)), ...over }), env)
  return JSON.parse(readFileSync(join(home, '.turnboard/spool', spoolFiles(home)[0]!), 'utf8'))
}
