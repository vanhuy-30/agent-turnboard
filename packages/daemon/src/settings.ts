import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export const DEFAULT_PORT = 4747

export type Settings = { port: number; claudeBin: string; token: string }

export function readSettings(home: string): Settings {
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
