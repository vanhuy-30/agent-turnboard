import en from './en.json'
import vi from './vi.json'

export type Lang = 'en' | 'vi'
export type MessageKey = keyof typeof en

const messages: Record<Lang, Record<MessageKey, string>> = { en, vi }

export function t(lang: Lang, key: MessageKey, vars: Record<string, string | number> = {}): string {
  return messages[lang][key].replace(/\{(\w+)\}/g, (whole, name: string) => String(vars[name] ?? whole))
}

export function formatWait(lang: Lang, ms: number): string {
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 1) return t(lang, 'wait.now')
  if (minutes < 60) return t(lang, 'wait.minutes', { n: minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t(lang, 'wait.hours', { n: hours })
  const n = Math.floor(hours / 24)
  return t(lang, n === 1 ? 'wait.day' : 'wait.days', { n })
}
