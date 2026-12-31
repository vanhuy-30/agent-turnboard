import AxeBuilder from '@axe-core/playwright'
import { expect } from '@playwright/test'
import { test } from './turnboard'

const BUSY = { n: 1, name: 'Fix the login', status: 'busy' } as const
const DONE = { n: 2, name: 'Landing page', status: 'idle' } as const

test('a waiting session shows up within 2 seconds and stays away once seen', async ({ page, turnboard }) => {
  await page.goto(turnboard.link)
  expect(page.url()).toBe(`${turnboard.url}/`)
  await expect(page.getByRole('heading', { name: 'Nothing is waiting for you' })).toBeVisible()

  turnboard.say(7, 'Two ways to do this.\n\nWhich one do you want?')
  const ticket = page.getByRole('button', { name: /my-site/ })
  await expect(ticket).toBeVisible({ timeout: 2000 })
  await expect(page).toHaveTitle('(1) Turnboard')
  await expect(ticket).toContainText('Which one do you want?')
  await ticket.click()
  await page.getByRole('button', { name: 'Mark as seen' }).click()
  await expect(ticket).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Nothing is waiting for you' })).toBeVisible()
})

test('a page without the token shows how to sign in', async ({ page, turnboard }) => {
  await page.goto(turnboard.url)
  await expect(page.getByRole('alert')).toContainText('turnboard open')
})

test.describe('with sessions', () => {
  test.use({ live: { sessions: [BUSY, DONE] } })

  test('draws the restaurant, without a single blocked or failed file', async ({ page, turnboard }) => {
    const problems: string[] = []
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
    page.on('pageerror', (e) => problems.push(String(e)))
    page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`))
    await page.goto(turnboard.link)
    await expect(page.locator('.mark:visible')).toHaveCount(2)
    await page.locator('.mark', { hasText: 'Landing page' }).click()
    await expect(page.getByRole('button', { name: /Landing page/, expanded: true })).toBeVisible()
    expect(problems).toEqual([])
  })

  for (const lang of ['English', 'Tiếng Việt']) {
    for (const hour of [12, 17, 23]) {
      test(`no serious accessibility problem, ${lang}, ${hour}:00`, async ({ page, turnboard }) => {
        await page.clock.setFixedTime(new Date(2026, 11, 31, hour))
        turnboard.event(3, 'PermissionRequest', { tool_name: 'Bash' })
        await page.goto(turnboard.link)
        await page.getByRole('button', { name: lang }).click()
        await page.getByRole('button', { name: /Landing page/ }).click()
        await expect(page.locator('.ticket')).toHaveCount(2)
        const { violations } = await new AxeBuilder({ page }).analyze()
        expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([])
      })
    }
  }

  test('fits a narrow window', async ({ page, turnboard }) => {
    await page.setViewportSize({ width: 420, height: 900 })
    await page.goto(turnboard.link)
    await expect(page.locator('.mark:visible')).toHaveCount(2)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(420)
  })

  test('holds still when nothing happens, also when the minute changes', async ({ page, turnboard }) => {
    await page.addInitScript(() => {
      const real = requestAnimationFrame
      Object.assign(window, { frames_: 0 })
      window.requestAnimationFrame = (f) => ((window as unknown as { frames_: number }).frames_++, real(f))
    })
    const frames = () => page.evaluate(() => (window as unknown as { frames_: number }).frames_)
    await page.goto(turnboard.link)
    await expect(page.locator('.mark:visible')).toHaveCount(2)
    await page.waitForTimeout(28_000)
    const before = await frames()
    expect(before).toBeGreaterThan(5)
    const untilMinute = 60_000 - (Date.now() % 60_000)
    await page.waitForTimeout(Math.min(untilMinute, 25_000) + 1500)
    expect(await frames()).toBe(before)
  })

  test('without motion, nothing keeps moving', async ({ page, turnboard }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(turnboard.link)
    await expect(page.locator('.mark:visible')).toHaveCount(2)
    const place = () => page.locator('.mark').first().getAttribute('style')
    turnboard.event(1, 'PermissionRequest', { tool_name: 'Bash' })
    await expect(page.locator('.mark.urgent')).toHaveCount(1)
    const settled = await place()
    await page.waitForTimeout(500)
    expect(await place()).toBe(settled)
  })
})
