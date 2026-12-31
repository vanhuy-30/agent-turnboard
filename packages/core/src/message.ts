const EXCERPT_LENGTH = 500
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s/

/** Guesses from plain text alone whether a finished message leaves the user a question. */
export function classifyMessage(text: string): 'asking' | 'done_unseen' {
  const paragraphs = withoutCodeAndLinks(text)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
  const last = paragraphs.at(-1) ?? ''
  // A question is often followed by its list of options.
  const tail = LIST_ITEM.test(last) ? [paragraphs.at(-2) ?? '', last] : [last]
  return tail.some((p) => /[?？]/.test(p)) ? 'asking' : 'done_unseen'
}

/** The end of the message, where the question or the result is. */
export function excerpt(text: string): string {
  return [...text.trim()].slice(-EXCERPT_LENGTH).join('')
}

function withoutCodeAndLinks(text: string): string {
  return text
    .replace(/^\s*(```|~~~)[\s\S]*?(?:^\s*\1|(?![\s\S]))/gm, '')
    .replace(/`[^`\n]*`/g, '')
    .replace(/https?:\/\/[^\s?？]*(?:[?？][^\s?？]+)*/g, '')
}
