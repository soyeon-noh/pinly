import { expect, test, type Page } from '@playwright/test'

/** src/features/canvas/debug/installDebugHook.ts 가 붙이는 개발용 API 중 여기서 쓰는 부분 */
interface PinlyDebugWindow {
  __pinly?: {
    viewport(): { x: number; y: number; scale: number } | null
    stage(): { findOne(selector: string): { listening(): boolean } | undefined } | null
  }
}

const viewport = (page: Page) =>
  page.evaluate(() => (window as PinlyDebugWindow).__pinly!.viewport()!)

const contentLayerListening = (page: Page) =>
  page.evaluate(() => (window as PinlyDebugWindow).__pinly!.stage()!.findOne('.content-layer')!.listening())

/** 페이지 좌표 → 캔버스 컨테이너 기준 좌표 → stage 좌표 */
async function stagePointAt(page: Page, pageX: number, pageY: number) {
  const box = (await page.getByTestId('canvas-stage').boundingBox())!
  const v = await viewport(page)
  return { x: (pageX - box.x - v.x) / v.scale, y: (pageY - box.y - v.y) / v.scale }
}

/** 캔버스 안의 한 점 (컨테이너 왼쪽 위 기준 비율) */
async function canvasPoint(page: Page, rx: number, ry: number) {
  const box = (await page.getByTestId('canvas-stage').boundingBox())!
  return { x: box.x + box.width * rx, y: box.y + box.height * ry }
}

const toolButton = (page: Page, name: string) =>
  page.getByRole('toolbar', { name: '캔버스 툴' }).getByRole('button', { name, exact: true })

test.beforeEach(async ({ page }) => {
  await page.goto('/projects/demo/canvases/sample')
  await expect(page.getByTestId('canvas-stage').locator('canvas').first()).toBeVisible()
  await page.waitForFunction(() => (window as PinlyDebugWindow).__pinly?.stage() != null)
})

test('처음 열면 아트보드 전체가 보이도록 맞춰진다', async ({ page }) => {
  // then — 1920×1080 아트보드가 920px 폭 캔버스 영역에 들어가려면 100% 보다 작아야 한다
  const v = await viewport(page)
  const box = (await page.getByTestId('canvas-stage').boundingBox())!
  expect(v.scale).toBeLessThan(1)
  expect(v.x).toBeGreaterThanOrEqual(0)
  expect(1920 * v.scale + v.x).toBeLessThanOrEqual(box.width)
  // 하단 툴바 자리를 비운다
  const toolbar = (await page.getByRole('toolbar', { name: '캔버스 툴' }).boundingBox())!
  expect(box.y + v.y + 1080 * v.scale).toBeLessThanOrEqual(toolbar.y)
})

test('⌘/Ctrl + 휠로 줌하면 포인터 아래 stage 좌표가 1px 이내로 유지된다 (Phase 1 완료 기준)', async ({ page }) => {
  // given
  const point = await canvasPoint(page, 0.3, 0.6)
  await page.mouse.move(point.x, point.y)
  const before = await stagePointAt(page, point.x, point.y)
  const scaleBefore = (await viewport(page)).scale

  // when — 확대했다가 일부 축소
  await page.keyboard.down('Control')
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -120)
  for (let i = 0; i < 2; i++) await page.mouse.wheel(0, 80)
  await page.keyboard.up('Control')

  // then
  await expect.poll(async () => (await viewport(page)).scale).toBeGreaterThan(scaleBefore)
  const after = await stagePointAt(page, point.x, point.y)
  expect(Math.abs(after.x - before.x)).toBeLessThan(1)
  expect(Math.abs(after.y - before.y)).toBeLessThan(1)
})

test('수정키 없는 휠은 화면을 이동한다', async ({ page }) => {
  // given
  const point = await canvasPoint(page, 0.5, 0.5)
  await page.mouse.move(point.x, point.y)
  const before = await viewport(page)

  // when
  await page.mouse.wheel(30, 50)

  // then
  await expect.poll(async () => (await viewport(page)).y).toBeCloseTo(before.y - 50)
  const after = await viewport(page)
  expect(after.x).toBeCloseTo(before.x - 30)
  expect(after.scale).toBe(before.scale)
})

test('손 툴로 드래그하면 그만큼 이동하고, 드래그 중에는 콘텐츠 히트 판정이 꺼진다', async ({ page }) => {
  // given
  await toolButton(page, '손').click()
  await expect(toolButton(page, '손')).toHaveAttribute('aria-pressed', 'true')
  const start = await canvasPoint(page, 0.5, 0.5)
  const before = await viewport(page)

  // when
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x + 120, start.y - 60, { steps: 6 })

  // then — 드래그 중
  expect(await contentLayerListening(page)).toBe(false)

  await page.mouse.up()
  const after = await viewport(page)
  expect(after.x - before.x).toBeCloseTo(120)
  expect(after.y - before.y).toBeCloseTo(-60)
  expect(await contentLayerListening(page)).toBe(true)
})

test('드래그가 캔버스 밖으로 나가도 끝까지 따라간다', async ({ page }) => {
  // given
  await toolButton(page, '손').click()
  // 이동 한계에 걸리지 않을 만큼만 — 캔버스 왼쪽 끝 근처에서 시작한다
  const start = await canvasPoint(page, 0.05, 0.5)
  const before = await viewport(page)

  // when — 왼쪽 패널 위(캔버스 밖)까지 끌고 갔다가 놓는다
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(10, start.y, { steps: 8 })
  await page.mouse.up()

  // then
  const after = await viewport(page)
  expect(after.x - before.x).toBeCloseTo(10 - start.x)
})

test('Space 를 누르고 있는 동안만 손 툴이 되고, 떼면 원래 툴(핀)로 돌아온다', async ({ page }) => {
  // given
  const start = await canvasPoint(page, 0.4, 0.4)
  const before = await viewport(page)

  // when
  await page.keyboard.down('Space')
  await expect(toolButton(page, '손')).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x - 80, start.y + 40, { steps: 4 })
  await page.mouse.up()
  await page.keyboard.up('Space')

  // then
  const after = await viewport(page)
  expect(after.x - before.x).toBeCloseTo(-80)
  await expect(toolButton(page, '핀')).toHaveAttribute('aria-pressed', 'true')
})

test('V·H 단축키로 툴을 바꾼다', async ({ page }) => {
  await page.keyboard.press('h')
  await expect(toolButton(page, '손')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('v')
  await expect(toolButton(page, '선택')).toHaveAttribute('aria-pressed', 'true')
})

test('줌 버튼 없이 단축키로 100%·화면 맞추기·확대를 한다', async ({ page }) => {
  // given
  const fitted = await viewport(page)
  await expect(page.getByTestId('zoom-level')).toHaveCount(0)

  // when / then
  await page.keyboard.press('Shift+Digit0')
  await expect.poll(async () => (await viewport(page)).scale).toBe(1)

  await page.keyboard.press('Shift+Digit1')
  await expect.poll(() => viewport(page)).toEqual(fitted)

  await page.keyboard.press('Control+Equal')
  await expect.poll(async () => (await viewport(page)).scale).toBeGreaterThan(fitted.scale)
})

test('줌은 800% 를 넘지 않는다', async ({ page }) => {
  // given
  const point = await canvasPoint(page, 0.5, 0.5)
  await page.mouse.move(point.x, point.y)

  // when
  await page.keyboard.down('Control')
  for (let i = 0; i < 40; i++) await page.mouse.wheel(0, -200)
  await page.keyboard.up('Control')

  // then
  await expect.poll(async () => (await viewport(page)).scale).toBe(8)
})

test('창 크기가 바뀌어도 사용자가 정한 줌·위치를 유지한다', async ({ page }) => {
  // given
  await page.keyboard.press('Shift+Digit0')
  await expect.poll(async () => (await viewport(page)).scale).toBe(1)
  const before = await viewport(page)

  // when
  await page.setViewportSize({ width: 1000, height: 700 })

  // then — 캔버스 크기는 따라가지만 뷰포트는 그대로
  await expect
    .poll(async () => (await page.getByTestId('canvas-stage').boundingBox())!.width)
    .toBe(1000 - 240 * 2)
  expect(await viewport(page)).toEqual(before)
})

test('손 툴로 아무리 밀어도 그림이 화면에서 사라지지 않는다 — 가장자리가 화면 가운데에서 멈춘다', async ({ page }) => {
  // given
  await toolButton(page, '손').click()
  const box = (await page.getByTestId('canvas-stage').boundingBox())!

  // when — 오른쪽·아래로 크게 여러 번 민다
  for (let i = 0; i < 4; i++) {
    const from = await canvasPoint(page, 0.1, 0.1)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + 700, from.y + 600, { steps: 5 })
    await page.mouse.up()
  }

  // then — 그림(1920×1080)의 왼쪽 위 끝이 화면 가운데에 있다
  const pushed = await viewport(page)
  expect(pushed.x).toBeCloseTo(box.width / 2, 0)
  expect(pushed.y).toBeCloseTo(box.height / 2, 0)

  // when — 휠로 반대쪽 끝까지
  const center = await canvasPoint(page, 0.5, 0.5)
  await page.mouse.move(center.x, center.y)
  for (let i = 0; i < 30; i++) await page.mouse.wheel(400, 400)

  // then — 오른쪽 아래 끝이 가운데
  await expect
    .poll(async () => {
      const v = await viewport(page)
      return Math.round(v.x + 1920 * v.scale)
    })
    .toBe(Math.round(box.width / 2))
})
