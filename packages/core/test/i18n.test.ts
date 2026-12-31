import { expect, test } from 'vitest'
import { formatWait, t, type MessageKey } from '../src/i18n'
import en from '../src/i18n/en.json'
import vi from '../src/i18n/vi.json'

test('both languages have the same keys and variables', () => {
  const shape = (m: Record<string, string>) =>
    Object.fromEntries(Object.entries(m).map(([k, v]) => [k, (v.match(/\{\w+\}/g) ?? []).sort()]))
  expect(shape(vi)).toEqual(shape(en))
})

test.each<[MessageKey, string, string]>([
  ['turn.needs_permission', 'NEEDS APPROVAL', 'CẦN CẤP QUYỀN'],
  ['turn.asking', 'ASKING YOU', 'ĐANG HỎI'],
  ['turn.interrupted', 'INTERRUPTED', 'BỊ NGẮT'],
  ['turn.done_unseen', 'DONE, UNSEEN', 'XONG, CHƯA XEM'],
  ['turn.working', 'RUNNING', 'ĐANG CHẠY'],
])('%s', (key, english, vietnamese) => {
  expect(t('en', key)).toBe(english)
  expect(t('vi', key)).toBe(vietnamese)
})

const MIN = 60_000
test.each([
  [-5000, 'just now', 'vừa xong'],
  [59_000, 'just now', 'vừa xong'],
  [21 * MIN + 59_000, '21 min', '21 phút'],
  [60 * MIN, '1 hr', '1 giờ'],
  [23 * 60 * MIN + 59 * MIN, '23 hr', '23 giờ'],
  [24 * 60 * MIN, '1 day', '1 ngày'],
  [49 * 60 * MIN, '2 days', '2 ngày'],
])('waiting %d ms', (ms, english, vietnamese) => {
  expect(formatWait('en', ms)).toBe(english)
  expect(formatWait('vi', ms)).toBe(vietnamese)
})
