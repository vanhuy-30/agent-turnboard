import { expect, test } from 'vitest'
import { classifyMessage, excerpt } from '../src/message'

test.each([
  ['Đã sửa xong. Bạn muốn giữ nút cũ không?', 'asking'],
  ['Which one do you want?\n\n- A\n- B', 'asking'],
  ['Which one?\n\n1. A\n2. B', 'asking'],
  ['Sao lại lỗi? Do thiếu khóa.\n\nĐã sửa xong.', 'done_unseen'],
  ['Chọn A hay B? Tôi nghiêng về A.', 'asking'],
  ['Xem https://x.dev/?id=1', 'done_unseen'],
  ['Bạn xem https://x.dev/a chưa?', 'asking'],
  ['Đã đọc https://x.dev/a?', 'asking'],
  ['Chạy `ls ?.txt`', 'done_unseen'],
  ['Xong.\n\n```sh\necho ok?\n```', 'done_unseen'],
  ['Chạy lệnh này nhé?\n\n```sh\nrm a\n```', 'asking'],
  ['Xong.\n\n```sh\necho ok?', 'done_unseen'],
  ['全部完成？', 'asking'],
  ['', 'done_unseen'],
])('%j → %s', (text, expected) => {
  expect(classifyMessage(text)).toBe(expected)
})

test('excerpt keeps the last 500 characters without splitting an emoji', () => {
  const result = excerpt('a'.repeat(600) + '👍')
  expect([...result]).toHaveLength(500)
  expect(result.endsWith('👍')).toBe(true)
})

test('excerpt keeps a short message whole', () => {
  expect(excerpt('  Xong.\n')).toBe('Xong.')
})
