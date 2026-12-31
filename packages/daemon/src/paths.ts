import { homedir } from 'node:os'
import { join } from 'node:path'

export function turnboardHome(): string {
  return process.env.TURNBOARD_HOME || join(homedir(), '.turnboard')
}
