import { join } from 'node:path'
import { expect } from '@playwright/test'
import { test } from './turnboard'

// Takes the pictures in the README: PICTURES=1 pnpm e2e
test.skip(!process.env.PICTURES, 'only on request')

const OUT = join(import.meta.dirname, '../../../docs/images')
const PEOPLE = [
  { n: 1, name: 'Search screen', status: 'busy' },
  { n: 2, name: 'Refactor payment module', status: 'busy' },
  { n: 3, name: 'Fix the login', status: 'idle' },
  { n: 4, name: 'Clean up photo storage', status: 'waiting' },
  { n: 5, name: 'Landing page', status: 'idle' },
] as const
test.use({ live: { sessions: [...PEOPLE] } })

for (const [lang, name, hour, question] of [
  ['English', 'en', 9, 'I found the cause: the session expires but the app keeps the old key.\n\nShould I sign the user in again quietly, or send them to the login screen?'],
  ['Tiếng Việt', 'vi', 17, 'Tôi tìm ra nguyên nhân: phiên hết hạn nhưng ứng dụng vẫn giữ khóa cũ.\n\nBạn muốn tự đăng nhập lại ngầm, hay về màn hình đăng nhập?'],
] as const) {
  test(`picture ${name}`, async ({ page, turnboard }) => {
    await page.clock.setSystemTime(new Date(2026, 11, 31, hour, 41))
    await page.setViewportSize({ width: 1440, height: 860 })
    turnboard.event(3, 'Stop', { last_assistant_message: question })
    turnboard.event(4, 'PermissionRequest', { tool_name: 'Bash', cwd: '/code/photo-box' })
    await page.goto(turnboard.link)
    await page.getByRole('button', { name: lang }).click()
    await expect(page.locator('.mark:visible')).toHaveCount(5)
    await page.waitForTimeout(2500)
    await page.screenshot({ path: join(OUT, `board-${name}.png`) })
  })
}

test('picture of a full house', async ({ page, turnboard }) => {
  await page.setViewportSize({ width: 1862, height: 974 })
  for (let n = 10; n < 18; n++) {
    turnboard.event(n, n % 3 ? 'Stop' : 'PermissionRequest', { cwd: `/code/app-${n}`, tool_name: 'Edit', last_assistant_message: n % 2 ? 'All 14 tests pass.' : 'Which one?' })
  }
  await page.goto(turnboard.link)
  await expect(page.locator('.mark:visible')).toHaveCount(9)
  await page.waitForTimeout(2500)
  await page.screenshot({ path: 'test-results/full-house.png' })
})
